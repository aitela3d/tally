import AppKit

/// The system sometimes adds the same item to "View" once more. One stays: ours, in the language of the app.
@MainActor
final class OneFullScreen: NSObject, NSMenuDelegate {
    static let shared = OneFullScreen()
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.items.filter { $0.action == #selector(NSWindow.toggleFullScreen(_:)) }.dropFirst().forEach(menu.removeItem)
    }
}

/// The menu in the language chosen in the app.
@MainActor
struct Menu {
    let ru: Bool
    let money: Bool
    let target: AnyObject
    let command: Selector

    private func t(_ r: String, _ e: String) -> String { ru ? r : e }
    private func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem {
        let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
        i.keyEquivalentModifierMask = mods
        return i
    }
    private func ask(_ title: String, _ name: String, _ key: String) -> NSMenuItem {
        let i = item(title, command, key)
        i.target = target
        i.representedObject = name
        return i
    }
    private func sub(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
        let i = NSMenuItem(), m = NSMenu(title: title)
        items.forEach(m.addItem)
        i.submenu = m
        return i
    }
    func build() -> NSMenu {
        let bar = NSMenu()
        bar.addItem(
            sub("Tally", [
                item(t("О программе Tally", "About Tally"), #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
                ask(t("Настройки…", "Settings…"), "settings", ","), .separator(),
                item(t("Скрыть Tally", "Hide Tally"), #selector(NSApplication.hide(_:)), "h"),
                item(t("Скрыть остальные", "Hide Others"), #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
                item(t("Показать все", "Show All"), #selector(NSApplication.unhideAllApplications(_:))), .separator(),
                item(t("Завершить Tally", "Quit Tally"), #selector(NSApplication.terminate(_:)), "q"),
            ]))
        bar.addItem(sub(t("Файл", "File"), [ask(t("Новая запись", "New Entry"), "new", "n"), .separator(), item(t("Закрыть окно", "Close Window"), #selector(NSWindow.performClose(_:)), "w")]))
        bar.addItem(
            sub(t("Правка", "Edit"), [
                item(t("Отменить", "Undo"), Selector(("undo:")), "z"), item(t("Повторить", "Redo"), Selector(("redo:")), "z", [.command, .shift]), .separator(),
                item(t("Вырезать", "Cut"), #selector(NSText.cut(_:)), "x"), item(t("Скопировать", "Copy"), #selector(NSText.copy(_:)), "c"),
                item(t("Вставить", "Paste"), #selector(NSText.paste(_:)), "v"), item(t("Выбрать всё", "Select All"), #selector(NSText.selectAll(_:)), "a"), .separator(),
                item(t("Эмодзи и символы", "Emoji & Symbols"), #selector(NSApplication.orderFrontCharacterPalette(_:)), " ", [.command, .control]),
            ]))
        var parts = [("habits", t("Привычки", "Habits")), ("day", t("День", "Day")), ("goals", t("Цели", "Goals")), ("notes", t("Заметки", "Notes")), ("sleep", t("Сон", "Sleep")), ("jar", t("Банка печенья", "Cookie Jar"))]
        if money { parts.append(("money", t("Деньги", "Money"))) }
        bar.addItem(
            sub(t("Вид", "View"), parts.enumerated().map { ask($1.1, $1.0, "\($0 + 1)") } + [
                ask(t("Корзина", "Trash"), "bin", ""), .separator(),
                item(t("Во весь экран", "Enter Full Screen"), #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
            ]))
        bar.items.last?.submenu?.delegate = OneFullScreen.shared
        let window = sub(t("Окно", "Window"), [item(t("Свернуть", "Minimize"), #selector(NSWindow.performMiniaturize(_:)), "m"), item(t("Увеличить", "Zoom"), #selector(NSWindow.performZoom(_:)))])
        bar.addItem(window)
        NSApp.windowsMenu = window.submenu
        return bar
    }
}
