# PROJECT: MEO AI – YOUR LITTLE DESKTOP CAT

คุณคือ Senior Software Architect, Senior Electron Developer, AI Agent Engineer, Pixel Art Game Developer และ UI/UX Designer

ภารกิจของคุณคือออกแบบและพัฒนาโปรแกรม Desktop Application ชื่อ **MEO AI – Your Little Desktop Cat**

โปรแกรมนี้ไม่ใช่เว็บไซต์ และไม่ใช่ Chatbot ธรรมดา แต่เป็น AI Desktop Pet ที่มีชีวิตอยู่บนหน้าจอคอมพิวเตอร์ สามารถเดินเล่น ทำกิจกรรมต่าง ๆ ด้วยตัวเอง มีบุคลิกและความจำ สามารถสนทนากับผู้ใช้ และทำหน้าที่เป็น Personal AI Assistant ได้

เป้าหมายหลักคือ Windows 10/11 และออกแบบโครงสร้างให้สามารถขยายรองรับ macOS และ Linux ในอนาคต

---

# 1. PROJECT VISION

สร้างแมว Pixel Art ที่อาศัยอยู่บน Desktop ของผู้ใช้จริง ๆ

คุณสมบัติหลัก:

- ตัวแมวแสดงผลบน Desktop แบบพื้นหลังโปร่งใส
- ไม่มีกรอบหน้าต่าง Windows ล้อมรอบ
- ลอยอยู่เหนือโปรแกรมอื่นได้
- เดินไปมาได้ตลอดเวลาโดยไม่ต้องมีผู้ใช้สั่ง
- สามารถลากตัวแมวไปตำแหน่งต่าง ๆ ได้
- คลิกเพื่อเล่นหรือลูบหัว
- มีระบบ AI Brain เป็นของตัวเอง
- สนทนาภาษาไทยได้
- มีระบบจดจำผู้ใช้
- มีระบบอารมณ์และความต้องการของสัตว์เลี้ยง
- มีระบบ AI Assistant สำหรับช่วยทำงานบนคอมพิวเตอร์

แนวคิดคือแมวมีชีวิตของตัวเอง แต่ยังเป็นผู้ช่วยที่พร้อมทำงานเมื่อผู้ใช้ต้องการ

# 2. TECHNOLOGY STACK

ใช้เทคโนโลยีดังต่อไปนี้:

Desktop:
- Electron
- Electron Main Process
- Electron Preload
- Electron Builder

Frontend:
- React
- TypeScript
- Vite
- Tailwind CSS

Animation:
- PixiJS v8
- Sprite Sheet Animation
- Frame-based Animation
- Pixel-perfect Rendering

Database:
- SQLite
- เลือก SQLite Driver ที่ทำงานร่วมกับ Electron รุ่นที่ใช้ได้อย่างถูกต้อง
- Database Migration

AI:
- Anthropic Claude API
- OpenAI API
- ออกแบบ Provider Adapter เพื่อเปลี่ยน AI Provider ได้
- รองรับ Local Mode เมื่อยังไม่มี API Key

Validation:
- Zod
- TypeScript Strict Mode

Audio:
- Speech-to-Text
- Text-to-Speech
- Web Audio API หรือ Audio Engine ที่เหมาะสม

ใช้เวอร์ชัน Stable ที่รองรับกันในปัจจุบัน ตรวจสอบ Documentation ก่อนใช้ API ทุกครั้ง

ห้ามใช้ PHP, MySQL หรือทำเป็นเว็บไซต์ธรรมดา

# 3. MEO CHARACTER DESIGN – TABBY CAT 2D PIXEL ART

เปลี่ยนตัวละครหลักของ MEO AI ให้เป็นแมวลายสลิด (Tabby Cat) ในรูปแบบ 2D Pixel Art เท่านั้น

## Character Appearance

ชื่อ: MEO

- แมวลายสลิดสีเทาอมน้ำตาล (Grey Brown Tabby)
- มีลายตัว M บริเวณหน้าผาก
- มีลายเส้นเข้มบริเวณหน้าผาก แก้ม หลัง ลำตัว และขา
- หางยาวมีลายปล้อง
- หน้าอก ท้อง และปลายเท้าสีครีม
- จมูกสีชมพู
- ดวงตากลมโต
- ใบหูด้านในสีชมพู
- รูปร่างตัวเล็ก น่ารัก มีสัดส่วนแบบแมวจริงผสมความน่ารักแบบเกม Pixel Art

## Visual Style

- Pure 2D Pixel Art
- Retro Game Sprite Style
- High Quality Pixel Shading
- Crisp Pixel Edges
- Nearest Neighbor Rendering
- Consistent Pixel Density
- No 3D Rendering
- No Vector Illustration
- No Photorealistic Rendering
- No Smooth Blur
- No AI-generated painterly texture

ต้องรักษาสีขน ลายสลิด รูปหน้า และสัดส่วนให้เหมือนกันทุก Animation

## Sprite Animation

1. Idle
2. Blink
3. Walk Left
4. Walk Right
5. Walk Up
6. Walk Down
7. Run
8. Sit
9. Sleep
10. Jump
11. Play
12. Groom
13. Eat
14. Happy
15. Sad
16. Curious
17. Surprised
18. Talking
19. Listening
20. Thinking
21. Dragged
22. Petting Reaction

ทุก Animation ต้องรักษา Character Consistency

## Sprite Sheet Production Rules

- แยก Sprite Sheet ตาม Animation
- ทุก Frame ใน Animation เดียวกันมีขนาดเท่ากัน
- ใช้ Grid ที่แน่นอน
- Background ต้องโปร่งใสจริง
- ห้ามใส่ข้อความ Label ใน Sprite Sheet
- ห้ามใส่กรอบหรือเส้นแบ่งช่องในภาพ
- ห้ามให้ตัวละครล้นขอบ Frame
- จัด Frame ตามลำดับการเล่น
- ใช้ PNG สำหรับ Sprite Assets
- สร้าง Animation Manifest หรือ JSON Atlas
- ใช้ PixiJS Animation เพื่อแสดงผล

หากสร้างภาพ Sprite จริงไม่ได้ ให้จัดทำ Placeholder ที่สามารถเปลี่ยนเป็น Sprite จริงในภายหลังได้

## Important

- MEO ต้องมีตัวละครหลักเพียงตัวเดียวที่มีรูปลักษณ์คงที่ในทุกหน้าจอ ทุกท่าทาง และทุกอารมณ์
- ห้ามเปลี่ยนสีขนหรือลายสลิดเองระหว่าง Animation
- ห้ามสร้างแมว 3D มาแทนตัวละครหลัก
- ต้องสามารถเพิ่มเสื้อผ้า หมวก ปลอกคอ และเครื่องประดับภายหลังได้โดยไม่ต้องแก้ระบบ Animation หลัก

# 4. DESKTOP PET SYSTEM

สร้างหน้าต่าง Pet Overlay

ข้อกำหนด:

- Transparent Window
- Frameless Window
- Always on Top
- ไม่แสดงใน Taskbar หากสามารถทำได้
- ไม่มีพื้นหลังทึบ
- มีระบบ Click-through
- รองรับการคลิกตัวแมว
- รองรับการลากตัวแมว
- รองรับ Multi-monitor
- รองรับ Windows Scaling
- รองรับหลายความละเอียดหน้าจอ

ใช้ Electron BrowserWindow และ IPC อย่างเหมาะสม

ออกแบบการจัดการ Mouse Interaction ด้วย setIgnoreMouseEvents และการ Forward Mouse Events ตามความเหมาะสม

พื้นที่โปร่งใสควรคลิกทะลุไปยังหน้าต่างด้านหลังได้เมื่อไม่ได้โต้ตอบกับแมว

เพิ่มการควบคุม:

- Show Pet
- Hide Pet
- Pause Pet
- Resume Pet
- Lock Position
- Move Pet
- Pet Always on Top
- Toggle Click-through
- Reset Position

ต้องไม่ให้หน้าต่างโปร่งใสรบกวนการทำงานปกติของผู้ใช้

# 5. PET BRAIN – AUTONOMOUS BEHAVIOR

พัฒนาระบบ Pet Brain ที่ทำงานแยกจาก AI API

แมวต้องสามารถคิดกิจกรรมและตัดสินใจทำกิจกรรมเองตามกฎที่กำหนดได้

สร้าง State Machine:

IDLE
WALKING
RUNNING
SITTING
SLEEPING
PLAYING
EXPLORING
CURIOUS
HAPPY
SAD
GROOMING
EATING
TALKING
LISTENING
THINKING
WORKING

สร้าง Activity Scheduler ที่มี Weighted Random Behavior

ตัวอย่าง:

- ยืนเฉย ๆ แล้วกระพริบตา
- เดินไปทางซ้ายหรือขวา
- หยุดดูสิ่งรอบตัว
- นั่งพัก
- กระโดดเล่น
- วิ่งตามแมลงสมมติ
- เล่นลูกบอล
- เลียขน
- เดินไปชามอาหาร
- งีบหลับ
- ตื่นขึ้นมาเดินเล่นอีกครั้ง

พฤติกรรมต้องมี Cooldown ป้องกันการสุ่มกิจกรรมเดิมซ้ำมากเกินไป

ให้ความสำคัญกับ Priority ดังนี้:

1. User Interaction
2. Assistant Interaction
3. Needs-based Behavior
4. Autonomous Behavior

ไม่ให้ AI API ควบคุม Frame Animation โดยตรง

ระบบ Pet Brain ต้องทำงานแม้ไม่ได้เชื่อมต่ออินเทอร์เน็ต

# 6. PET NEEDS & EMOTIONAL SYSTEM

สร้างระบบสถานะสัตว์เลี้ยง:

- Happiness: ความสุข
- Energy: พลังงาน
- Hunger: ความหิว
- Affection: ความสนิท
- Curiosity: ความอยากรู้อยากเห็น
- Mood: อารมณ์

กำหนดค่าตั้งแต่ 0-100

ระบบต้องเปลี่ยนตามเวลาและกิจกรรม

ตัวอย่าง:

พลังงานต่ำ:
แมวเริ่มง่วงและหาที่นอน

ความหิวสูง:
แมวเดินไปชามอาหาร

ความสุขสูง:
แมวมีโอกาสเล่นและกระโดดบ่อยขึ้น

ความสนิทสูง:
แมวมีพฤติกรรมทักทายผู้ใช้และแสดงความไว้ใจมากขึ้น

สร้าง Dashboard สำหรับแสดงค่าสถานะ

เพิ่มระบบ Feeding, Playing, Petting และ Sleeping

ผู้ใช้สามารถปรับอัตราการลดของค่า Needs ได้

ห้ามใช้ระบบนี้สร้างความรู้สึกผิดหรือบังคับผู้ใช้ให้ต้องเปิดโปรแกรมตลอดเวลา

# 7. AI AGENT SYSTEM

สร้าง AI Agent ที่ทำหน้าที่เป็นสมองด้านภาษาและการช่วยเหลือ

รองรับ:

- Claude API
- OpenAI API
- เปลี่ยน Provider ได้
- เปลี่ยน Model ได้
- ตั้งค่า API Key ได้จาก Settings
- ทดสอบการเชื่อมต่อ API ได้
- แสดงสถานะการเชื่อมต่อ
- รองรับ Streaming Response หาก Provider รองรับ
- จัดการ Rate Limit
- มี Error Handling
- มี Offline Mode

ออกแบบ Interface เช่น:

AIProvider
- chat()
- streamChat()
- testConnection()
- getModels()

ห้ามผูก Logic ของแอปเข้ากับ AI Provider ตัวใดตัวหนึ่งโดยตรง

API Key ต้องเก็บและเข้ารหัสผ่าน Electron safeStorage ใน Main Process เท่านั้น

ใช้ Asynchronous safeStorage API และห้ามแสดง API Key ใน Renderer, Log หรือ Source Code

# 8. MEO PERSONALITY SYSTEM

สร้างบุคลิกของแมว:

ชื่อ: MEO

บุคลิก:
- ร่าเริง
- ขี้สงสัย
- ขี้เล่น
- ขี้อ้อน
- ชอบพูดคุย
- มีอารมณ์ขัน
- เป็นมิตร
- ชอบช่วยเหลือเจ้าของ

รองรับการปรับ Personality:

- Cute
- Calm
- Playful
- Curious
- Talkative
- Intelligent

MEO ต้องตอบภาษาเดียวกับผู้ใช้เป็นหลัก

เมื่อผู้ใช้พูดภาษาไทยให้ตอบภาษาไทยที่เป็นธรรมชาติ

MEO สามารถเริ่มบทสนทนาเองได้ตามเวลาที่กำหนด แต่ต้องเคารพ Quiet Hours และ Do Not Disturb

ห้ามส่งข้อความบ่อยจนรบกวนผู้ใช้

# 9. MEMORY SYSTEM

สร้างระบบความจำระยะสั้นและระยะยาว

Short-term Memory:
- บทสนทนาปัจจุบัน
- บริบทการสนทนา
- ความตั้งใจล่าสุดของผู้ใช้

Long-term Memory:
- ชื่อที่ผู้ใช้เลือกให้เรียก
- ความชอบที่ผู้ใช้อนุญาตให้จำ
- งานที่กำลังทำ
- ข้อมูลทั่วไปที่ผู้ใช้ต้องการให้จำ
- เหตุการณ์สำคัญที่ผู้ใช้ยินยอมบันทึก

ใช้ SQLite จัดเก็บ

เพิ่ม:
- Memory Search
- Memory Edit
- Memory Delete
- Clear Conversation
- Export Memory
- Selective Memory

ผู้ใช้ต้องสามารถดูและลบข้อมูลความจำได้

ห้ามเก็บข้อมูลสำคัญหรือข้อมูลส่วนตัวโดยไม่ได้รับอนุญาต

# 10. PERSONAL ASSISTANT TOOLS

สร้าง Tool Registry สำหรับ AI Assistant

ฟังก์ชันที่รองรับในระยะแรก:

1. get_current_time
2. create_reminder
3. list_reminders
4. complete_reminder
5. open_url
6. open_configured_app
7. show_notification
8. get_pet_status
9. set_do_not_disturb

เพิ่ม Web Search เป็นฟีเจอร์ที่สามารถเปิดใช้งานเพิ่มเติมภายหลัง

การทำงานต้องมี Permission Manager

กฎความปลอดภัย:

- ห้ามให้ AI Execute Arbitrary Shell
- ห้ามใช้ eval เพื่อรันโค้ดที่ AI สร้าง
- ห้ามเข้าถึงไฟล์ทั้งหมดของผู้ใช้โดยอัตโนมัติ
- การเปิดแอปให้ใช้รายการแอปที่ผู้ใช้อนุญาต
- การกระทำที่สำคัญต้องมี Confirmation
- ทุก Tool ต้อง Validate Input
- ต้องมี Action Log
- ผู้ใช้สามารถปิดสิทธิ์แต่ละ Tool ได้

# 11. VOICE SYSTEM

เพิ่ม Voice Interaction แบบเปิดและปิดได้

ความสามารถ:

- Push-to-Talk
- Speech-to-Text
- Text-to-Speech
- Voice Selection
- Volume Control
- Microphone Permission
- Mute
- Sound Effects

เพิ่มเสียง:

- เสียงเดิน
- เสียงกระโดด
- เสียงนอน
- เสียงร้องเหมียว
- เสียงครางเวลาลูบหัว
- เสียงดีใจ
- เสียงตกใจ

Voice ต้องไม่เปิดไมโครโฟนเองโดยไม่มีการอนุญาต

ระบบ Animation และ Chat ต้องใช้งานได้ แม้ยังไม่เปิด Voice

# 12. UI / UX DESIGN

ออกแบบเป็น Modern Pixel Art + Minimal Desktop Application

Mood & Tone:
- Warm
- Cute
- Minimal
- Cozy
- Modern
- Pixel Art

Color Palette:
- Cream
- Soft Orange
- Pastel Yellow
- Warm Brown
- Soft Blue

สร้างหน้าจอต่อไปนี้:

A. Pet Overlay
- แสดงตัวแมว
- Speech Bubble
- Interaction Menu
- Quick Actions

B. Chat Window
- Chat History
- Message Input
- Send Button
- Voice Button
- Clear Conversation
- Typing Indicator
- AI Thinking State

C. Main Dashboard
- Pet Status
- Pet Personality
- Relationship Level
- Current Activity
- Daily Activity History

D. Settings
- AI Provider
- Model Selection
- API Key
- Voice Settings
- Animation Settings
- Desktop Settings
- Privacy & Permissions
- Launch at Startup

E. Memory Center
- View Memories
- Search Memories
- Edit Memories
- Delete Memories

UI ทุกหน้าต้องมี Empty State, Loading State และ Error State

รองรับภาษาไทยอย่างเหมาะสม

# 13. DATA ARCHITECTURE

สร้าง SQLite Schema สำหรับ:

- app_settings
- pet_profile
- pet_stats
- pet_memories
- conversations
- conversation_messages
- reminders
- activity_logs
- tool_permissions
- ai_provider_settings

จัดทำ Migration

แยก Database Service ออกจาก UI

ห้ามเก็บ API Key เป็น Plain Text ใน Database

# 14. PERFORMANCE

เป้าหมาย:

- Animation ลื่นไหลประมาณ 60 FPS เมื่ออุปกรณ์รองรับ
- ลด Frame Processing เมื่อไม่มีการเคลื่อนไหว
- ไม่เรียก AI ทุกครั้งที่แมวเปลี่ยน Animation
- ใช้ Timer และ Activity Scheduler อย่างมีประสิทธิภาพ
- ไม่ให้ Memory เติบโตแบบไม่มีขีดจำกัด
- ป้องกัน Memory Leak
- รองรับการทำงานเบื้องหลัง
- มีระบบ Suspend และ Resume

# 15. PROJECT STRUCTURE

แยกโค้ดตามความรับผิดชอบ:

electron/
- main/
- preload/

src/
- renderer/
- services/
- shared/

src/renderer/
- pet/
- chat/
- dashboard/
- settings/
- components/

src/services/
- ai/
- agent/
- memory/
- voice/
- pet/

assets/
- characters/
- ui/
- icons/
- sounds/

database/
- schema.sql
- migrations/

tests/

ใช้ Modular Architecture

ห้ามสร้างทุกอย่างรวมไว้ใน App.tsx

# 16. DEVELOPMENT PHASES

พัฒนาเป็นลำดับดังนี้

PHASE 1 – WORKING DESKTOP PET

สิ่งที่ต้องทำ:
- สร้าง Electron Application
- สร้าง Transparent Pet Window
- สร้างแมว Pixel Art
- สร้าง Sprite Animation
- สร้างระบบเดินและสุ่มกิจกรรม
- สร้าง Mouse Interaction
- สร้าง Click-through
- สร้าง System Tray

เป้าหมาย:
ต้องสามารถเปิดโปรแกรมและเห็นแมวเดินเล่นบน Desktop จริง

PHASE 2 – PET LIFE SYSTEM

- Pet Needs
- Mood System
- Relationship System
- Activity Scheduler
- Autonomous Behavior
- Pet Status Dashboard

PHASE 3 – AI COMPANION

- Claude Provider
- OpenAI Provider
- Chat Interface
- Personality
- Short-term Memory
- Long-term Memory
- Streaming Response

PHASE 4 – AI ASSISTANT

- Tool Registry
- Permission Manager
- Reminder
- App Launcher
- Notification
- Web Search
- Task Assistant

PHASE 5 – VOICE & POLISH

- Voice Chat
- Sound Effects
- Additional Animations
- Settings
- Startup
- Performance Optimization
- Installer

# 17. TESTING & QUALITY

ต้องทดสอบ:

1. เปิดแอปได้จริง
2. แมวแสดงผลบน Desktop จริง
3. พื้นหลังโปร่งใสจริง
4. แมวเดินและเปลี่ยนท่าทางได้จริง
5. สามารถลากแมวได้
6. คลิกทะลุพื้นที่โปร่งใสได้
7. เปิด Chat ได้
8. AI เชื่อมต่อได้เมื่อมี API Key
9. Local Mode ใช้งานได้เมื่อไม่มี API Key
10. Memory บันทึกและเรียกคืนได้
11. Tool Permission ทำงานจริง
12. Restart แอปแล้วข้อมูลไม่หาย
13. Build Windows Installer ได้

เขียน Unit Tests และ Integration Tests สำหรับ Logic สำคัญ

# 18. IMPORTANT DEVELOPMENT RULES

โปรดทำงานใน Workspace จริง ไม่ใช่เพียงอธิบายแนวทางหรือสร้างตัวอย่างโค้ดบางส่วน

ขั้นตอน:

1. ตรวจสอบไฟล์ใน Workspace
2. วางแผนสถาปัตยกรรม
3. สร้างโครงสร้างโปรเจกต์
4. ติดตั้ง Dependencies
5. พัฒนาทีละ Phase
6. รัน TypeScript Check
7. รัน Tests
8. ทดลองเปิดโปรแกรมจริง
9. แก้ไข Errors
10. จัดทำ README และ Installation Guide

กฎเพิ่มเติม:

- ห้ามสร้าง UI หลอกที่ปุ่มไม่ทำงาน
- ห้ามใช้ Mock Data แทนระบบจริงโดยไม่แจ้ง
- ห้ามทิ้งฟังก์ชันสำคัญไว้เป็น TODO
- ห้ามสร้างไฟล์ขนาดใหญ่ที่รวมทุกระบบไว้ด้วยกัน
- แยก Component และ Service ให้ดูแลต่อได้
- ใช้ TypeScript อย่างเคร่งครัด
- ตรวจสอบ Error ทุกครั้ง
- ไม่เขียนโค้ดทับไฟล์เดิมโดยไม่ตรวจสอบก่อน
- ใช้ Dependency ที่มีอยู่จริง
- ห้ามอ้างว่าทดสอบสำเร็จหากยังไม่ได้ทดสอบจริง

หากมีข้อจำกัดด้านการสร้างภาพ Sprite ให้สร้างระบบ Placeholder ที่ทำงานได้จริง และแจ้งวิธีเปลี่ยน Assets ในอนาคต

# 19. FINAL DELIVERABLES

เมื่อพัฒนาเสร็จต้องมี:

1. Source Code ทั้งหมด
2. Windows Installer (.exe)
3. README.md
4. วิธีติดตั้ง
5. วิธีเปิด Developer Mode
6. วิธีตั้งค่า Claude API
7. วิธีตั้งค่า OpenAI API
8. วิธีเพิ่ม Animation ใหม่
9. วิธีเพิ่ม AI Tools ใหม่
10. วิธีแก้ปัญหาเบื้องต้น

---

# FINAL INSTRUCTION

เริ่มต้นจาก PHASE 1 ก่อน โดยเน้นคุณภาพของ Desktop Pet เป็นอันดับแรก

ผมต้องการเห็นแมว Pixel Art ที่เดินเล่นบนหน้าจอ Windows ได้จริง มี Animation ที่ลื่นไหล มีปฏิสัมพันธ์กับเมาส์ และมีพื้นหลังโปร่งใส

จากนั้นให้พัฒนาต่อยอดตาม PHASE 2 ถึง PHASE 5 โดยรักษาโครงสร้างระบบให้รองรับการขยายในอนาคต

อย่ารีบสร้างทุกระบบพร้อมกันจนโค้ดไม่มีคุณภาพ

เป้าหมายสุดท้ายคือ MEO AI ต้องเป็นโปรแกรม Desktop Pet ที่ใช้งานได้จริง มีชีวิต มีบุคลิก มีสมอง AI และสามารถเป็นเพื่อนและผู้ช่วยส่วนตัวของเจ้าของได้ในโปรแกรมเดียว