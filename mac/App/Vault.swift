import Foundation
import SQLite3

/// Entries on the disk: one database, photos as files next to it, copies of the last 14 days.
/// Every save is all or nothing. A damaged database is put aside, never erased.
actor Vault {
    struct Row: Sendable {
        let id: String
        let json: String?
    }
    struct Failure: Error, CustomStringConvertible {
        let description: String
    }
    static let keepDays = 14
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    private let home: URL
    private var db: OpaquePointer?
    private var file: URL { home.appending(path: "tally.sqlite") }
    private var backups: URL { home.appending(path: "Backups") }
    private var damaged: URL { home.appending(path: "Damaged") }
    private var photos: URL { home.appending(path: "Photos") }

    init(home: URL) {
        self.home = home
    }

    // MARK: Reading

    func load() throws -> (records: String, kv: String) {
        try open()
        var records: [String] = [], pairs: [String] = []
        try each("SELECT json FROM rec") { records.append(Self.text($0, 0)) }
        try each("SELECT k, json FROM kv") { pairs.append("\(Self.quoted(Self.text($0, 0))):\(Self.text($0, 1))") }
        return ("[\(records.joined(separator: ","))]", "{\(pairs.joined(separator: ","))}")
    }

    // MARK: Writing

    func save(records: [Row], kv: [Row]) throws {
        try open()
        try transaction { try self.put(records, kv) }
    }

    /// "Delete everything": first the copies and whatever was put aside, then the database. Only settings stay.
    func clear(records: [Row], kv: [Row], keepPhotos: Set<String>) throws {
        try open()
        for folder in [backups, damaged] where FileManager.default.fileExists(atPath: folder.path) {
            try FileManager.default.removeItem(at: folder)
        }
        try transaction {
            try self.run("DELETE FROM rec")
            try self.run("DELETE FROM kv")
            try self.put(records, kv)
        }
        // Erased entries must not survive in the free pages of the file either.
        try run("VACUUM")
        try run("PRAGMA wal_checkpoint(TRUNCATE)")
        try dropPhotos(photoIds().filter { !keepPhotos.contains($0) })
    }

    private func put(_ records: [Row], _ kv: [Row]) throws {
        for r in records { try run("INSERT OR REPLACE INTO rec (id, json) VALUES (?, ?)", [r.id, r.json ?? "null"]) }
        for p in kv {
            if let json = p.json {
                try run("INSERT OR REPLACE INTO kv (k, json) VALUES (?, ?)", [p.id, json])
            } else {
                try run("DELETE FROM kv WHERE k = ?", [p.id])
            }
        }
    }

    // MARK: Copies

    /// The daily copy and copies before anything important: an update, loading a file, turning on sync.
    func backup(label: String, now: Date = .now) throws {
        try open()
        try FileManager.default.createDirectory(at: backups, withIntermediateDirectories: true)
        let day = now.formatted(.iso8601.year().month().day())
        let name = label == "day" ? day : "\(day) \(Int(now.timeIntervalSince1970)) \(label.filter { $0.isLetter || $0.isNumber || $0 == "-" })"
        let ready = backups.appending(path: "\(name).sqlite"), draft = backups.appending(path: "draft.tmp")
        try? FileManager.default.removeItem(at: draft)
        try run("VACUUM INTO ?", [draft.path])
        guard Self.sound(draft) else { throw Failure(description: "bad copy") }
        try? FileManager.default.removeItem(at: ready)
        try FileManager.default.moveItem(at: draft, to: ready)
        let all = copies(), days = all.filter { !$0.lastPathComponent.contains(" ") }, rest = all.filter { $0.lastPathComponent.contains(" ") }
        for old in days.dropFirst(Self.keepDays) + rest.dropFirst(Self.keepDays) { try? FileManager.default.removeItem(at: old) }
    }

    /// Newest first.
    private func copies() -> [URL] {
        let list = (try? FileManager.default.contentsOfDirectory(at: backups, includingPropertiesForKeys: nil)) ?? []
        return list.filter { $0.pathExtension == "sqlite" }.sorted { $0.lastPathComponent > $1.lastPathComponent }
    }

    // MARK: Photos

    func photo(_ id: String) throws -> Data? {
        let f = try photoFile(id)
        return FileManager.default.fileExists(atPath: f.path) ? try Data(contentsOf: f) : nil
    }
    func putPhoto(_ id: String, _ data: Data) throws {
        try FileManager.default.createDirectory(at: photos, withIntermediateDirectories: true)
        try data.write(to: photoFile(id), options: .atomic)
    }
    func dropPhotos(_ ids: [String]) throws {
        for id in ids {
            let f = try photoFile(id)
            if FileManager.default.fileExists(atPath: f.path) { try FileManager.default.removeItem(at: f) }
        }
    }
    func photoIds() -> [String] {
        let list = (try? FileManager.default.contentsOfDirectory(at: photos, includingPropertiesForKeys: nil)) ?? []
        return list.filter { $0.pathExtension == "jpg" }.map { $0.deletingPathExtension().lastPathComponent }
    }
    private func photoFile(_ id: String) throws -> URL {
        guard (1...64).contains(id.count), id.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }) else { throw Failure(description: "bad photo id") }
        return photos.appending(path: "\(id).jpg")
    }

    // MARK: Database

    func close() {
        guard let db else { return }
        try? run("PRAGMA wal_checkpoint(TRUNCATE)")
        sqlite3_close_v2(db)
        self.db = nil
    }

    private func open() throws {
        guard db == nil else { return }
        let files = FileManager.default
        try files.createDirectory(at: home, withIntermediateDirectories: true)
        let missing = !files.fileExists(atPath: file.path)
        if missing || !Self.sound(file) { try recover(missing: missing) }
        var fresh: OpaquePointer?
        let code = sqlite3_open_v2(file.path, &fresh, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE | SQLITE_OPEN_FULLMUTEX, nil)
        guard code == SQLITE_OK, let fresh else {
            sqlite3_close_v2(fresh)
            throw Failure(description: "open \(code)")
        }
        db = fresh
        do {
            sqlite3_busy_timeout(fresh, 5000)
            try run("PRAGMA journal_mode = WAL")
            // An entry counts as saved only when the disk has confirmed it.
            try run("PRAGMA synchronous = FULL")
            try run("PRAGMA fullfsync = ON")
            try run("PRAGMA secure_delete = ON")
            try run("CREATE TABLE IF NOT EXISTS rec (id TEXT PRIMARY KEY, json TEXT NOT NULL) WITHOUT ROWID")
            try run("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, json TEXT NOT NULL) WITHOUT ROWID")
        } catch {
            sqlite3_close_v2(fresh)
            db = nil
            throw error
        }
    }

    /// No database, or a damaged one: the last good copy is used. Sync reads the rest again.
    private func recover(missing: Bool) throws {
        let files = FileManager.default
        if !missing {
            try files.createDirectory(at: damaged, withIntermediateDirectories: true)
            let stamp = Int(Date.now.timeIntervalSince1970 * 1000)
            for tail in ["", "-wal", "-shm"] where files.fileExists(atPath: file.path + tail) {
                try files.moveItem(atPath: file.path + tail, toPath: damaged.appending(path: "\(stamp).sqlite\(tail)").path)
            }
        }
        for tail in ["-wal", "-shm"] { try? files.removeItem(atPath: file.path + tail) }
        guard let copy = copies().first(where: Self.sound) else {
            if missing { return }
            throw Failure(description: "damaged, no copies")
        }
        try files.copyItem(at: copy, to: file)
        // The checksum will not match, so the app reads the whole storage again and not only what is new.
        var db: OpaquePointer?
        guard sqlite3_open_v2(file.path, &db, SQLITE_OPEN_READWRITE, nil) == SQLITE_OK else { return }
        sqlite3_exec(db, "INSERT OR REPLACE INTO kv (k, json) VALUES ('sum', '-1')", nil, nil, nil)
        sqlite3_close_v2(db)
    }

    private static func sound(_ file: URL) -> Bool {
        var db: OpaquePointer?, ask: OpaquePointer?
        defer {
            sqlite3_finalize(ask)
            sqlite3_close_v2(db)
        }
        guard sqlite3_open_v2(file.path, &db, SQLITE_OPEN_READWRITE, nil) == SQLITE_OK,
            sqlite3_prepare_v2(db, "PRAGMA quick_check(1)", -1, &ask, nil) == SQLITE_OK, sqlite3_step(ask) == SQLITE_ROW
        else { return false }
        return text(ask, 0) == "ok"
    }

    private func transaction(_ body: () throws -> Void) throws {
        try run("BEGIN IMMEDIATE")
        do {
            try body()
            try run("COMMIT")
        } catch {
            try? run("ROLLBACK")
            throw error
        }
    }
    private func run(_ sql: String, _ values: [String] = []) throws {
        try each(sql, values) { _ in }
    }
    private func each(_ sql: String, _ values: [String] = [], _ row: (OpaquePointer?) -> Void) throws {
        var s: OpaquePointer?
        defer { sqlite3_finalize(s) }
        guard sqlite3_prepare_v2(db, sql, -1, &s, nil) == SQLITE_OK else { throw failure() }
        for (i, v) in values.enumerated() { sqlite3_bind_text(s, Int32(i + 1), v, Int32(v.utf8.count), Self.transient) }
        while true {
            switch sqlite3_step(s) {
            case SQLITE_ROW: row(s)
            case SQLITE_DONE: return
            default: throw failure()
            }
        }
    }
    private func failure() -> Failure { Failure(description: "sqlite \(sqlite3_extended_errcode(db))") }
    private static func text(_ s: OpaquePointer?, _ i: Int32) -> String {
        guard let p = sqlite3_column_text(s, i) else { return "null" }
        return String(decoding: UnsafeBufferPointer(start: p, count: Int(sqlite3_column_bytes(s, i))), as: UTF8.self)
    }
    private static func quoted(_ s: String) -> String {
        (try? JSONEncoder().encode(s)).map { String(decoding: $0, as: UTF8.self) } ?? "\"\""
    }
}
