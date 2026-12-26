import XCTest

final class VaultTests: XCTestCase {
    private var home: URL!
    override func setUpWithError() throws { home = FileManager.default.temporaryDirectory.appending(path: "tally-\(UUID().uuidString)") }
    override func tearDownWithError() throws { try? FileManager.default.removeItem(at: home) }
    private func row(_ id: String, _ v: Int) -> Vault.Row { .init(id: id, json: "{\"id\":\"\(id)\",\"v\":\(v)}") }
    private func files(_ dir: String) -> [String] { ((try? FileManager.default.contentsOfDirectory(atPath: home.appending(path: dir).path)) ?? []).sorted() }

    func testKeepsAcrossRestart() async throws {
        let a = Vault(home: home)
        try await a.save(records: [row("a", 1), row("б\"\n", 2)], kv: [.init(id: "x\"", json: "\"да\""), .init(id: "y", json: "1")])
        try await a.save(records: [row("a", 3)], kv: [.init(id: "y", json: nil)])
        // Not closed on purpose: as if the app was killed.
        let r = try await Vault(home: home).load()
        let kv = try JSONSerialization.jsonObject(with: Data(r.kv.utf8)) as? [String: String]
        XCTAssertEqual(kv, ["x\"": "да"])
        XCTAssertTrue(r.records.contains("\"v\":3"))
        XCTAssertFalse(r.records.contains("\"v\":1"))
    }
    func testKeepsFourteenDays() async throws {
        let v = Vault(home: home)
        try await v.save(records: [row("a", 1)], kv: [])
        let start = Date(timeIntervalSince1970: 1_798_800_000)
        for i in 0..<40 { try await v.backup(label: "day", now: start.addingTimeInterval(Double(i) * 86400)) }
        for i in 0..<20 { try await v.backup(label: "before-sync", now: start.addingTimeInterval(Double(i))) }
        XCTAssertEqual(files("Backups").filter { !$0.contains(" ") }.count, 14)
        XCTAssertEqual(files("Backups").filter { $0.contains(" ") }.count, 14)
        XCTAssertFalse(files("Backups").contains("draft.tmp"))
    }
    func testDamagedBaseComesBackFromCopy() async throws {
        let v = Vault(home: home)
        try await v.save(records: (0..<500).map { row("r\($0)", $0) }, kv: [.init(id: "sum", json: "42")])
        try await v.backup(label: "day")
        await v.close()
        let file = home.appending(path: "tally.sqlite")
        var bytes = try Data(contentsOf: file)
        for i in stride(from: 4096, to: bytes.count, by: 7) { bytes[i] = 0x55 }
        try bytes.write(to: file)
        let r = try await Vault(home: home).load()
        XCTAssertEqual((try JSONSerialization.jsonObject(with: Data(r.records.utf8)) as? [Any])?.count, 500)
        XCTAssertTrue(r.kv.contains("\"sum\":-1"))
        XCTAssertEqual(files("Damaged").filter { $0.hasSuffix(".sqlite") }.count, 1)
    }
    func testLostBaseComesBackFromCopyAndGarbageWithoutCopyIsKept() async throws {
        let v = Vault(home: home)
        try await v.save(records: [row("a", 1)], kv: [])
        try await v.backup(label: "day")
        await v.close()
        let file = home.appending(path: "tally.sqlite")
        try FileManager.default.removeItem(at: file)
        let back = try await Vault(home: home).load()
        XCTAssertTrue(back.records.contains("\"a\""))
        try FileManager.default.removeItem(at: home.appending(path: "Backups"))
        try Data(repeating: 7, count: 9000).write(to: file)
        do { _ = try await Vault(home: home).load(); XCTFail("an error was expected") } catch {}
        XCTAssertFalse(files("Damaged").isEmpty)
    }
    func testWipeLeavesNoTrace() async throws {
        let v = Vault(home: home), secret = "a very secret word"
        try await v.save(records: [.init(id: "a", json: "\"\(secret)\"")], kv: [])
        try await v.putPhoto("p1", Data([1, 2])); try await v.putPhoto("p2", Data([3]))
        try await v.backup(label: "day")
        try await v.clear(records: [row("set", 1)], kv: [.init(id: "k", json: "1")], keepPhotos: ["p2"])
        let r = try await v.load(), ids = await v.photoIds()
        XCTAssertFalse(r.records.contains(secret))
        XCTAssertTrue(r.records.contains("\"set\""))
        XCTAssertEqual(ids, ["p2"])
        let all = FileManager.default.enumerator(at: home, includingPropertiesForKeys: nil)!.allObjects as! [URL]
        for f in all { if let d = try? Data(contentsOf: f) { XCTAssertNil(d.range(of: Data(secret.utf8)), f.lastPathComponent) } }
    }
    func testPhotoNamesCannotEscape() async throws {
        let v = Vault(home: home)
        for bad in ["../x", "", "a/b", String(repeating: "a", count: 65)] { do { try await v.putPhoto(bad, Data()); XCTFail(bad) } catch {} }
        try await v.putPhoto("ok-1", Data([9]))
        let d = try await v.photo("ok-1"), none = try await v.photo("no")
        XCTAssertEqual(d, Data([9])); XCTAssertNil(none)
    }
}
