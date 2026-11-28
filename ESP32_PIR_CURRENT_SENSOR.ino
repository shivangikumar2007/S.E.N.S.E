const int PIR_PIN = 25;
const int CURRENT_PIN = 34;  // Input-only analog pin (ADC1_CH6)

void setup() {
  Serial.begin(115200);
  delay(1000); // Allow Serial Monitor to initialize

  // Set ADC resolution explicitly to 12-bit (0-4095)
  analogReadResolution(12);
  // Set attenuation to read full 0V - 3.3V range accurately
  analogSetAttenuation(ADC_11db);

  pinMode(PIR_PIN, INPUT);
  // Note: GPIO 34 is input-only on ESP32 and does not require pinMode()

  Serial.println("SENSE PIR + Current Sensor Test");
  Serial.println("Waiting 30 seconds for PIR sensor to stabilize...");
  
  // Non-blocking style countdown so Serial doesn't appear frozen
  for (int i = 30; i > 0; i--) {
    Serial.print("Stabilizing: ");
    Serial.print(i);
    Serial.println("s remaining");
    delay(1000);
  }

  Serial.println("Ready!");
}

void loop() {
  // Read PIR sensor
  int motion = digitalRead(PIR_PIN);

  // Take 20 samples and average them to reduce analog noise from the current sensor
  long sumRaw = 0;
  const int samples = 20;
  for (int i = 0; i < samples; i++) {
    sumRaw += analogRead(CURRENT_PIN);
    delay(2);
  }
  int currentRaw = sumRaw / samples;

  // Convert ADC reading to voltage (ESP32, 12-bit ADC, 3.3V reference)
  float sensorVoltage = (currentRaw * 3.3) / 4095.0;

  // Display PIR readings
  if (motion == HIGH) {
    Serial.println("Motion detected!");
  } else {
    Serial.println("No motion detected.");
  }

  // Display current sensor readings
  Serial.print("Current Sensor Raw Value: ");
  Serial.println(currentRaw);

  Serial.print("Sensor Voltage: ");
  Serial.print(sensorVoltage, 3);
  Serial.println(" V");

  Serial.println("---------------------------");

  delay(500);
}