---
id: "install"
title: "Установка Lilo на Mac, Windows или Linux"
summary: "Скачайте Lilo, откройте впервые, обойдите SmartScreen в Windows и подсказки AppImage в Linux."
section: "getting-started"
order: 2
keywords: ["install", "download", "mac", "macos", "windows", "smartscreen", "linux", "appimage", "deb", "update", "dmg"]
appContext: ["view.home"]
status: "ready"
---

# Установка Lilo на Mac, Windows или Linux

Новейшую версию берите на **Releases page** проекта Lilo на GitHub (github.com/Kadwood/lilo/releases/latest). У каждого релиза есть файл `SHA256SUMS` — им проверяют, что загрузку не изменили по пути.

## Mac

Нужен macOS 13 или новее. Подходят Apple Silicon и Intel.

1. Скачайте `Lilo_<version>_universal.dmg`.
2. Откройте и перетащите **Lilo** в **Applications**.
3. Запустите Lilo. Lilo подписан и нотаризован Apple. В первый раз macOS сообщит, что программу скачали из интернета. Нажмите **Open**.
4. При первом поиске машин в сети macOS спросит доступ к **Local Network**. Разрешите. Без этого Lilo не найдёт вышивальную машину.

## Windows

Нужна 64-bit Windows.

1. Скачайте `Lilo_<version>_x64-setup.exe` и запустите.
2. Windows может показать синее окно **Windows protected your PC**. Это SmartScreen: установщик Lilo пока без подписи кода. Это не значит, что файл плохой.
3. **More info**, затем **Run anyway**.

Установщик только для вашего пользователя. Права администратора не нужны.

## Linux

Нужен 64-bit Linux. Выберите один файл.

- **AppImage:** `Lilo_<version>_amd64.AppImage`. Сделайте исполняемым: `chmod +x Lilo_*.AppImage`, затем двойной щелчок или запуск из терминала. На новых Ubuntu нужен FUSE 2: `sudo apt install libfuse2`.
- **Deb package:** `Lilo_<version>_amd64.deb`, затем `sudo apt install ./Lilo_*.deb`.

## Обновления

Lilo при запуске раз в день проверяет Releases. Если есть новая версия, баннер предлагает **Install and restart**. Lilo обращается только к этой странице. Проверку можно отключить или запустить вручную: **Lilo Link** → **Settings** → **Updates**.

## Дальше

Откройте Lilo и следуйте [Your first design in five minutes](first-design.md).