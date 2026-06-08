# YouTube Helper Extension

Browser Extension (Chrome / Edge) สำหรับ **บล็อกโฆษณา YouTube ก่อนขึ้น** + **Bind Adblock Filter List** + กด “Video paused. Continue watching?” อัตโนมัติ

## ฟีเจอร์

- **บล็อกโฆษณาก่อนขึ้น** (ไม่ใช่รอขึ้นแล้วกดข้าม)
  - ดัก `ytInitialPlayerResponse` ลบ `adPlacements` / `playerAds` / `adSlots` ตั้งแต่โหลดหน้า
  - ดัก `fetch` และ `XMLHttpRequest` สำหรับ `/youtubei/v1/player` แล้วตัดโฆษณาออกจาก response
  - บล็อก request ไปยัง ad server ผ่าน `declarativeNetRequest`
- **Bind Adblock Filter List**
  - ดึง filter list จาก EasyList (`easylist_adservers.txt`, `easylist_general_block.txt`)
  - แปลง `||domain^` เป็น dynamic DNR rules (สูงสุด ~5,000 กฎ)
  - ดึง cosmetic rules สำหรับ `youtube.com` มาฉีดเป็น CSS เพิ่มเติม
- **ป้องกัน AdBlock Detection**
  - ซ่อน `ytd-enforcement-message-view-model`
  - ปิด `adBlockMessageViewModel`
  - ตั้งค่า `adBlocksFound = 0`, `hasAllowedInstreamAd = true`
- **Fallback กดข้ามโฆษณา** — ถ้ารอดมาได้จริง ๆ จะกด Skip / fast-forward ให้
- **กด “Video paused. Continue watching?” ให้อัตโนมัติ**

## วิธีติดตั้ง

### Google Chrome / Microsoft Edge

1. เปิด Chrome แล้วไปที่ `chrome://extensions/`
2. เปิด **Developer mode**
3. กด **Load unpacked** แล้วเลือกโฟลเดอร์โปรเจคนี้
4. เปิด YouTube ทดสอบ

> หมายเหตุ: Extension ใช้ Manifest V3 + DNR + scripting API รองรับ Chrome/Edge เวอร์ชันล่าสุดเป็นหลัก

## ไฟล์สำคัญ

- `manifest.json` — คอนฟิก Extension
- `background.js` — Service worker + ดึง/แปลง Adblock Filter List
- `inject.js` — รันในโลกของเว็บ (MAIN world) → ดัก player response, fetch, XHR, anti-detection
- `content.js` — Fallback + กด Continue Watching + ฉีด cosmetic filter CSS
- `styles.css` — ซ่อนโฆษณาแบนเนอร์/overlay และ UI adblock detection
- `rules.json` — กฎ DNR ฐานรากสำหรับบล็อก ad/tracking requests

## หมายเหตุ

- Extension ทำงานบน `*.youtube.com` และ `music.youtube.com`
- ไม่มีการเก็บ/ส่งข้อมูลส่วนตัวใด ๆ
- Filter list อัปเดตอัตโนมัติทุก 24 ชม. หรือตอนติดตั้ง/เปิดบราวเซอร์
- หาก YouTube เปลี่ยนโครงสร้างหรือขึ้นข้อความ anti-adblock ใหม่ อาจต้องรออัปเดต filter list หรือเพิ่มกฎเอง
