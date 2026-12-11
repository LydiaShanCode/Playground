/*
  OLED Link: shows frames sent from the phone page (oled-link/index.html) over Bluetooth LE
  on a 0.96" SSD1306 128x64 I2C OLED.

  Board:     any ESP32 with Bluetooth LE (ESP32, ESP32-C3, ESP32-S3; NOT the ESP32-S2)
  Libraries: Adafruit SSD1306 + Adafruit GFX (Library Manager). BLE comes with the ESP32 board package.

  Wiring (OLED -> ESP32):
    GND -> GND
    VCC -> 3V3
    SCL -> SCL pin below
    SDA -> SDA pin below
*/
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>

// ---- I2C pins: change to match your board ----
// classic ESP32 dev board: SDA 21, SCL 22 | ESP32-C3 SuperMini: SDA 8, SCL 9 | XIAO ESP32S3/C3: SDA D4, SCL D5
#define OLED_SDA 21
#define OLED_SCL 22
#define OLED_ADDR 0x3C   // most modules; try 0x3D if the screen stays dark

// must match the phone page
#define SERVICE_UUID "6e0a0001-7b3c-4c1e-9a43-0f1e5d1a0b01"
#define FRAME_UUID   "6e0a0002-7b3c-4c1e-9a43-0f1e5d1a0b01"

const int W = 128, H = 64, FRAME_BYTES = W * H / 8;   // 1 bit per pixel, row-major, MSB = leftmost pixel

Adafruit_SSD1306 display(W, H, &Wire, -1);
uint8_t rxBuf[FRAME_BYTES];      // filled by the Bluetooth task
uint8_t frameBuf[FRAME_BYTES];   // drawn by loop()
volatile bool frameReady = false;
volatile bool connected = false;
portMUX_TYPE bufLock = portMUX_INITIALIZER_UNLOCKED;
BLEServer *server;

void showMessage(const char *line1, const char *line2) {
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 20); display.println(line1);
  display.setCursor(0, 36); display.println(line2);
  display.display();
}

class ServerEvents : public BLEServerCallbacks {
  void onConnect(BLEServer *s) override { connected = true; }
  void onDisconnect(BLEServer *s) override {
    connected = false;
    BLEDevice::startAdvertising();   // let the phone reconnect
  }
};

// each write is [offset low, offset high, data...]; the chunk that reaches the end completes the frame
class FrameEvents : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override {
    auto v = c->getValue();          // std::string (core 2.x) or String (core 3.x); both have c_str()/length()
    const uint8_t *d = (const uint8_t *)v.c_str();
    size_t n = v.length();
    if (n < 3) return;
    size_t off = d[0] | (d[1] << 8), len = n - 2;
    if (off + len > FRAME_BYTES) return;
    memcpy(rxBuf + off, d + 2, len);
    if (off + len == FRAME_BYTES) {
      portENTER_CRITICAL(&bufLock);
      memcpy(frameBuf, rxBuf, FRAME_BYTES);
      frameReady = true;
      portEXIT_CRITICAL(&bufLock);
    }
  }
};

void setup() {
  Serial.begin(115200);
  Wire.begin(OLED_SDA, OLED_SCL);
  Wire.setClock(400000);             // fast I2C: a full frame takes ~25 ms
  if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR)) {
    Serial.println("SSD1306 not found: check wiring and OLED_ADDR");
    while (true) delay(1000);
  }
  showMessage("OLED-Link", "open the page, tap 2");

  BLEDevice::init("OLED-Link");
  BLEDevice::setMTU(517);            // bigger packets: a frame in ~5 writes
  server = BLEDevice::createServer();
  server->setCallbacks(new ServerEvents());
  BLEService *service = server->createService(SERVICE_UUID);
  BLECharacteristic *frame = service->createCharacteristic(FRAME_UUID,
      BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR);
  frame->setCallbacks(new FrameEvents());
  service->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("Advertising as OLED-Link");
}

void loop() {
  static uint8_t drawBuf[FRAME_BYTES];
  static bool wasConnected = false;
  if (frameReady) {
    portENTER_CRITICAL(&bufLock);
    memcpy(drawBuf, frameBuf, FRAME_BYTES);
    frameReady = false;
    portEXIT_CRITICAL(&bufLock);
    display.clearDisplay();
    display.drawBitmap(0, 0, drawBuf, W, H, SSD1306_WHITE);
    display.display();
  }
  if (connected != wasConnected) {
    wasConnected = connected;
    if (connected) showMessage("Connected", "waiting for frames");
    else showMessage("OLED-Link", "open the page, tap 2");
  }
  delay(2);
}
