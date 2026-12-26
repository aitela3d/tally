import Foundation
import Security

/// The GitHub key in the Keychain. It never gets into the database, copies or logs.
struct Secret: Sendable {
    let account: String

    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "app.tally.Tally.github", kSecAttrAccount as String: account]
    }
    func read() throws -> String? {
        var ask = query, out: CFTypeRef?
        ask[kSecReturnData as String] = true
        let code = SecItemCopyMatching(ask as CFDictionary, &out)
        if code == errSecItemNotFound { return nil }
        guard code == errSecSuccess, let data = out as? Data else { throw Vault.Failure(description: "keychain \(code)") }
        return String(data: data, encoding: .utf8)
    }
    func write(_ value: String) throws {
        if value.isEmpty {
            let code = SecItemDelete(query as CFDictionary)
            guard code == errSecSuccess || code == errSecItemNotFound else { throw Vault.Failure(description: "keychain \(code)") }
            return
        }
        let data = Data(value.utf8)
        var code = SecItemUpdate(query as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if code == errSecItemNotFound {
            var item = query
            item[kSecValueData as String] = data
            item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            code = SecItemAdd(item as CFDictionary, nil)
        }
        guard code == errSecSuccess else { throw Vault.Failure(description: "keychain \(code)") }
    }
}
