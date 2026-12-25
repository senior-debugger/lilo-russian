---
id: "lilo-link-wifi"
title: "Настройка отправки по Wi‑Fi через Lilo Link"
summary: "Подключите Brother или Baby Lock к Wi‑Fi, чтобы Lilo нашёл машину и отправлял дизайны."
section: "sending"
order: 1
keywords: ["lilo link", "wifi", "wi-fi", "brother", "baby lock", "machine", "2.4 ghz", "network", "scan", "discover", "pair", "ip address", "saved machines", "local network"]
appContext: ["view.link", "link.machines", "link.settings"]
status: "ready"
---

# Настройка отправки по Wi‑Fi через Lilo Link

**Lilo Link** — часть Lilo, которая общается с вышивальной машиной по Wi‑Fi. Работает с **Brother** и **Baby Lock** со встроенным Wi‑Fi. Остальные машины — через [USB stick](usb-stick.md).

## Перед началом

- **У машины должен быть Wi‑Fi.** Ищите символ Wi‑Fi на экране или коробке.
- **Сеть 2,4 GHz.** Большинство вышивальных машин не подключаются к 5 GHz. Если у роутера одно имя для обеих полос, подключите машину к 2,4 GHz. Если имена разные — с «2.4» или без «5G».
- **Компьютер и машина в одной сети.** Не гостевая. Не отдельный офисный Wi‑Fi. В разных сетях Lilo машину не увидит.

## Подключить машину

1. На машине откройте **Wi-Fi settings** и подключитесь к сети 2,4 GHz. Дальше — по инструкции машины.
2. Убедитесь, что машина показывает подключение.

## Найти в Lilo

1. **Lilo Link** вверху окна. Раздел **Machines**.
2. **Scan network**. Lilo ищет в локальной сети и показывает находки в **Discovered on the network**.
3. **Save** у вашей машины. Она попадёт в **Saved machines**.
4. **Test** — проверка соединения.

Lilo определяет машину сам. Адрес вводить не нужно. Если скан пуст, можно ввести IP вручную в **Add machine manually**. IP показывается на экране Wi‑Fi или сети машины.

## Mac: Local Network

При первом скане macOS спросит **Local Network**. **Allow**. Если отказали по ошибке: **System Settings, Privacy and Security, Local Network** — включите Lilo.

## Windows и Linux: файрвол

Если скан ничего не находит при правильных настройках, файрвол или антивирус могут блокировать Lilo. Разрешите Lilo в домашней (частной) сети.

## Дальше

См. [Send a design](send-a-design.md). При проблемах — [Wi-Fi troubleshooting](send-troubleshooting.md).