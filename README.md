# Manual Rebalance Studio (GitHub Pages + Google Sheets 24/7)

## ขั้นตอนที่ 1: ตั้งค่า Google Apps Script (Backend + Telegram 24/7)
1. เปิด Google Sheet `Bitunix Manual Rebalance & Trade Log (XAUT/USDT)`
2. ไปที่ **Extensions → Apps Script** แล้วนำโค้ดในไฟล์ `Code.gs` ไปวางแทนที่ทั้งหมด
3. แก้ไข `TELEGRAM_TOKEN` และ `CHAT_ID` ใน `GLOBAL_CONFIG` แล้วกด **Save**
4. กด **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - กด Deploy แล้วคัดลอก **Web App URL** (ลงท้ายด้วย `/exec`)
5. ตั้งแจ้งเตือน 24/7: ไปที่เมนูรูปนาฬิกา **Triggers → Add Trigger** เลือก `checkAllCoinsAndAlert` แบบ **Time-driven → Every 1 minute** (หรือ 5 minutes)

## ขั้นตอนที่ 2: นำขึ้น GitHub Pages (เปิดได้ทุกเครื่อง)
1. สร้าง Repository ใหม่บน GitHub (เช่น `rebalance-studio`)
2. อัปโหลดไฟล์ `index.html` เข้าไปที่ root ของ repo
3. ไปที่ **Settings → Pages → Build and deployment → Branch: main / root → Save**
4. เปิดลิงก์ `https://<username>.github.io/rebalance-studio/` จากมือถือหรือคอม
5. เข้าแท็บ **แจ้งเตือน Telegram & 24/7** วาง **Web App URL** แล้วกด **ส่งขึ้น Cloud** (ครั้งต่อไปข้อมูลจะซิงก์ข้ามเครื่องให้อัตโนมัติ)
