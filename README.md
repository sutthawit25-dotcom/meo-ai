# MEO AI – Your Little Desktop Cat

แมวลายสลิด Pixel Art ที่อาศัยอยู่บนหน้าจอ Windows เดินเล่น นอน เล่นไหมพรม และตอบสนองต่อเมาส์ได้เอง

**เล่นในเบราว์เซอร์:** https://sutthawit25-dotcom.github.io/meo-ai/ · **ดาวน์โหลดสำหรับ Windows:** [Releases](https://github.com/sutthawit25-dotcom/meo-ai/releases/latest)

**เวอร์ชัน 0.4.0 = PHASE 1 (Working Desktop Pet)** ทำงานออฟไลน์ทั้งหมด ยังไม่มี AI แชต ความจำ ค่าความหิว/ความสุข หรือเสียง สเปกเต็มอยู่ที่ [docs/SPEC.md](docs/SPEC.md)

## ติดตั้ง

1. เปิด `MEO-AI-Setup-0.4.0.exe` แล้วกด Next → Install
2. ไฟล์ยังไม่ได้เซ็นใบรับรอง Windows SmartScreen อาจเตือน ให้กด **More info → Run anyway**
3. แมวจะโผล่มุมขวาล่าง และมีไอคอนใน System Tray (อาจซ่อนอยู่หลังปุ่ม ^)

ถอนการติดตั้งที่ Settings → Apps → MEO AI ส่วนการตั้งค่าอยู่ที่ `%APPDATA%\MEO AI\settings.json`

## วิธีเล่น

| ทำ | ผล |
|---|---|
| คลิกหัว หรือถูเมาส์ไปมาบนหัว | ลูบหัว |
| คลิกตัว | ตกใจหรือทักทาย |
| ลากตัวแมว | อุ้มไปวางที่อื่น |
| คลิกขวาที่แมว | ปุ่มลัด: ลูบ อาหาร เล่น นอน/ปลุก เลือกแมว แต่งตัว และเมนูเต็ม |
| คลิกพื้นที่ใสรอบตัว | ทะลุไปยังหน้าต่างด้านหลัง |
| คลิกขวาไอคอนใน Tray | ซ่อน พัก ล็อกตำแหน่ง อยู่บนสุด คลิกทะลุ ขนาด พื้นที่เดิน เครื่องแต่งตัว รีเซ็ตตำแหน่ง ออก |

### เลือกแมว

มี 6 ตัว: MEO (ลายสลิด) เปอร์เซีย เมนคูน บริติชชอร์ตแฮร์ วิเชียรมาศ และแมวส้ม ทุกตัวมีท่าครบเท่ากัน เปลี่ยนได้ที่คลิกขวา → แมว หรือ Tray → เลือกแมว โปรแกรมจำตัวที่เลือกไว้

### แต่งตัว

มี 22 ชิ้น: หมวก 11 แบบ และของที่คอ 11 แบบ ใส่พร้อมกันได้อย่างละชิ้น เลือกที่คลิกขวา → แต่งตัว หรือ Tray → หมวก / ของที่คอ

ถ้าเปิด "คลิกทะลุตัวแมว" แล้วต้องการจับแมวอีกครั้ง ให้ปิดจากเมนูใน Tray

## สำหรับนักพัฒนา

ต้องมี Node.js 22.12 ขึ้นไป (`winget install OpenJS.NodeJS.LTS`) แล้วรันใน PowerShell:

```powershell
npm install
npm run dev         # เปิดแบบ Developer Mode แก้ UI แล้วเห็นผลทันที
npm run typecheck
npm test
npm run dist:win    # ได้ตัวติดตั้งใน release\
npm run dev:web     # หน้าเว็บสำหรับ GitHub Pages
```

```
electron/main/       หน้าต่าง ตำแหน่ง เมาส์ Tray การตั้งค่า
electron/preload/    สะพาน IPC ที่จำกัดคำสั่ง
src/shared/          ชนิดข้อมูลและ Zod schema ที่ใช้ร่วมกัน
src/services/pet/    Pet Brain: กิจกรรม ตัวสุ่ม การเดิน (ไม่พึ่ง Electron หรือเน็ต)
src/renderer/pet/    PixiJS, สปริงของตัวแมว, ฟองคำพูด, ปุ่มลัด
src/renderer/web/    หน้าเว็บที่ใช้แมวชุดเดียวกับแอป
assets/characters/   Sprite Sheet และ manifest.json
assets/accessories/  เครื่องแต่งตัว
tools/sprites/       สคริปต์สร้าง Sprite จากภาพต้นแบบ
```

### เปลี่ยนภาพหรือเพิ่ม Animation

1. วาด PNG แถวเดียว ทุกเฟรมขนาด 96×72 เรียงซ้ายไปขวา พื้นใส เท้าอยู่ที่ x=48, y=70 และไม่แตะขอบเฟรม
2. วางใน `assets/characters/meo/` แล้วเพิ่มใน `manifest.json`:

```json
"wave": { "sheet": "wave.png", "frames": 6, "fps": 8, "loop": true, "anchors": [ … ] }
```

`anchors` ต้องมีครบทุกเฟรม เป็นตำแหน่งหัวและคอสำหรับติดเครื่องแต่งตัว ถ้าภาพวาดหันซ้ายให้ใส่ `"facing": "left"`

3. ให้แมวใช้ท่านั้นโดยเพิ่มกิจกรรมใน `src/services/pet/activities.ts`
4. รัน `npm test` ซึ่งตรวจขนาดเฟรม ความใส ขอบภาพ และจำนวนสี

`npm run sprites` (Python 3, Pillow, NumPy, SciPy) จะสร้างชีตทั้งหมดใหม่จาก `tools/sprites/reference.png` และเขียนทับไฟล์เดิม

ท่าใน `build.py` สร้างด้วยฟังก์ชัน `rig()` ซึ่งขยับหัว หาง หู และขาแยกกัน ปรับความแรงหรือจำนวนเฟรมได้ที่นั่น

### เพิ่มแมวตัวใหม่

สร้างโฟลเดอร์ `assets/characters/<id>/` ที่มี `manifest.json`, `icon.png` (44×40) และ PNG ครบทุกท่าตามตัวอย่าง `persian` แอปจะแสดงในเมนูเองเมื่อเปิดใหม่ ส่วนหน้าเว็บให้เพิ่มใน `assets/characters/index.json` ด้วย ถ้ามีภาพท่าหลัก 10 ท่า ใช้ `tools/sprites/extract_breeds.py` และ `build_breeds.py` สร้างท่าที่เหลือได้

### ออกเวอร์ชันใหม่

แก้เลข `version` ใน `package.json` แล้ว push แท็กเดียวกัน เช่น `v0.2.1` (หรือกดสร้าง Release ด้วยแท็กนั้นบนหน้า GitHub) GitHub Actions จะทดสอบ สร้างตัวติดตั้งบน Windows และลงใน Releases ให้ ส่วนหน้าเว็บอัปเดตทุกครั้งที่ push เข้า `main`

### เพิ่มเครื่องแต่งตัว

วาดเพิ่มใน `tools/sprites/accessories.py` แล้วรันไฟล์นั้น หรือสร้าง `assets/accessories/<id>/image.png` และ `accessory.json` ตามตัวอย่าง `party-hat` (หน้าเว็บให้เพิ่มใน `index.json` ด้วย) เมนูจะแสดงเองเมื่อเปิดแอปใหม่ ไม่ต้องแก้ Animation

## แก้ปัญหา

- **หาแมวไม่เจอ:** Tray → แสดงแมว หรือ กลับตำแหน่งเริ่มต้น หรือเปิดโปรแกรมซ้ำเพื่อเรียกแมวมาหาเมาส์
- **คลิกแมวไม่ได้:** ปิด "คลิกทะลุตัวแมว" ใน Tray
- **การตั้งค่าเพี้ยน:** ออกจากโปรแกรม ลบ `%APPDATA%\MEO AI\settings.json` แล้วเปิดใหม่
- **แก้ภาพแล้วเปิดไม่ได้:** กล่องข้อความจะบอกว่า manifest ผิดตรงไหน

## เฟสถัดไป

PHASE 2 ค่าความต้องการ อารมณ์ และ Dashboard (SQLite) → PHASE 3 แชต Claude/OpenAI และความจำ → PHASE 4 เครื่องมือผู้ช่วย → PHASE 5 เสียงและเก็บงาน
วิธีตั้งค่า API และเพิ่ม AI Tools จะอยู่ในคู่มือเมื่อถึงเฟสนั้น
