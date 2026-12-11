# OLED Link

Your phone runs the `dither-audio` visualizer and listens with its own mic; an ESP32 shows
each frame on a 0.96" SSD1306 128×64 I²C OLED, sent over Bluetooth LE (~20 fps).

## Wiring (OLED → ESP32)

| OLED | ESP32 dev board | ESP32-C3 SuperMini | XIAO ESP32C3/S3 |
|------|-----------------|--------------------|-----------------|
| GND  | GND             | GND                | GND             |
| VCC  | 3V3             | 3V3                | 3V3             |
| SCL  | GPIO 22         | GPIO 9             | D5              |
| SDA  | GPIO 21         | GPIO 8             | D4              |

Set `OLED_SDA` / `OLED_SCL` at the top of the sketch to match. The ESP32-S2 has no Bluetooth LE.

## ESP32

1. Arduino IDE → Boards Manager → install **esp32** (Espressif).
2. Library Manager → install **Adafruit SSD1306** (accept Adafruit GFX + BusIO).
3. Open `esp32_oled_link/esp32_oled_link.ino`, pick your board, upload.
4. The OLED shows "OLED-Link · open the page, tap 2". Blank? Try `OLED_ADDR 0x3D`, check SDA/SCL.

## Phone

Open `/oled-link/` (HTTPS) in **Chrome on Android**, or in the **Bluefy** app on iPhone
(Safari has no Web Bluetooth). Tap **1 · Listen**, then **2 · Connect** and pick *OLED-Link*.
Keep the page open and the screen on.
