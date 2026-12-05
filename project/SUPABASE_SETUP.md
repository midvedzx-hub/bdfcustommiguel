# ตั้งค่าบัญชีคลาวด์ (ล็อกอิน Discord + ซิงก์การ์ด/เด็ค)

ทำครั้งเดียวต่อโปรเจกต์ Supabase ใช้เวลาประมาณ 10 นาที

## 1) สร้างตารางในฐานข้อมูล
1. Supabase Dashboard → **SQL Editor** → **New query**
2. เปิดไฟล์ `supabase/schema.sql` คัดลอกทั้งไฟล์ไปวาง → กด **Run**
   (รันซ้ำได้ ไม่ทำให้ข้อมูลหาย)

## 2) สร้างแอป Discord
1. ไปที่ https://discord.com/developers/applications → **New Application** ตั้งชื่ออะไรก็ได้
2. เมนู **OAuth2** → คัดลอก **Client ID** และกด **Reset Secret** เพื่อคัดลอก **Client Secret**
3. ที่ **Redirects** กด Add Redirect แล้วใส่  
   `https://<PROJECT-REF>.supabase.co/auth/v1/callback`  
   (หา `<PROJECT-REF>` ได้จาก Supabase → Project Settings → General หรือจาก URL ของโปรเจกต์)
   แล้วกด Save Changes

## 3) เปิดล็อกอิน Discord ใน Supabase
1. Supabase → **Authentication** → **Providers** → **Discord** → เปิด **Enable**
2. ใส่ Client ID / Client Secret จากข้อ 2 → Save
3. Supabase → **Authentication** → **URL Configuration**
   - **Site URL**: ใส่ลิงก์เว็บบน Vercel เช่น `https://ชื่อเว็บของคุณ.vercel.app`
   - **Redirect URLs**: เพิ่ม `https://ชื่อเว็บของคุณ.vercel.app/**` (ถ้าจะรันในเครื่องเพิ่ม `http://localhost:5173/**` ด้วย)

## 4) ใส่ค่าให้เว็บ
ค่าทั้งสองหาได้ที่ Supabase → **Project Settings** → **API**
- `VITE_SUPABASE_URL` = Project URL
- `VITE_SUPABASE_ANON_KEY` = คีย์ **anon / public**

**บน Vercel:** Project → Settings → Environment Variables → เพิ่มทั้งสองตัว (ติ๊กทุก Environment) → ไปที่ Deployments กด **Redeploy**  
**ในเครื่อง:** คัดลอก `.env.example` เป็น `.env` แล้วแก้ค่า

> ⚠️ ห้ามใส่คีย์ `service_role` ในเว็บเด็ดขาด คีย์ anon ออกแบบมาให้อยู่ฝั่งเว็บได้ เพราะมีกฎ Row Level Security (ในไฟล์ SQL) กันไม่ให้ใครอ่าน/แก้ข้อมูลของคนอื่น

## 5) ทดสอบ
1. เปิดเว็บ → หน้าแรกจะมีแถบ **"เข้าสู่ระบบด้วย Discord"**
2. ล็อกอิน → แถบเปลี่ยนเป็นชื่อ/รูปโปรไฟล์ และขึ้น "ซิงก์แล้ว"
3. สร้างหรือแก้การ์ดสักใบ รอ 2–3 วินาที แล้วดูที่ Supabase → **Table Editor** → `user_items` ควรมีแถวใหม่
4. เปิดเว็บจากอีกเครื่อง/เบราว์เซอร์ ล็อกอินบัญชีเดียวกัน ข้อมูลจะตามมา

## วิธีทำงาน (สั้น ๆ)
- ข้อมูลยังเก็บในเครื่องเป็นหลัก (เร็วและใช้ออฟไลน์ได้) แล้วซิงก์ตามหลังทุกครั้งที่บันทึก เมื่อกลับมาที่แท็บ เมื่อเน็ตกลับมา และทุก 90 วินาที
- ซิงก์: การ์ด เด็ค Flag คีย์เวิร์ดกำหนดเอง และกติกาเกม
- แก้ชนกัน: ฉบับที่แก้ล่าสุดชนะเป็นรายใบ (การ์ด 1 ใบ / เด็ค 1 เด็ค) การลบจะส่งต่อไปทุกเครื่องด้วย
- ออกจากระบบ: เลือกได้ว่าจะล้างข้อมูลในเครื่องนี้ด้วยไหม (ข้อมูลบนคลาวด์ไม่หาย)
- ถ้าเครื่องนี้เคยซิงก์กับอีกบัญชี แล้วล็อกอินบัญชีใหม่ เกมจะถามว่าจะรวมข้อมูลหรือล้างก่อน

## แก้ปัญหาที่พบบ่อย
- **Invalid OAuth2 redirect_uri** (หน้า Discord): ใน Discord Developer Portal → OAuth2 → Redirects ต้องมี `https://<PROJECT-REF>.supabase.co/auth/v1/callback` ตรงทุกตัวอักษร และกด Save Changes
- **permission denied for table user_items** (แถบซิงก์): ตารางยังไม่ให้สิทธิ์ผู้ล็อกอิน รัน 2 บรรทัดนี้ใน SQL Editor (หรือรัน `supabase/schema.sql` ใหม่ทั้งไฟล์) แล้วกด "ซิงก์ตอนนี้":
  ```sql
  grant usage on schema public to authenticated;
  grant select, insert, update, delete on table public.user_items to authenticated;
  ```

## ข้อจำกัดของเวอร์ชันนี้
- รูปการ์ดยังเก็บในตัวการ์ดเป็น base64 (ใช้ได้เลย แต่กินพื้นที่ฐานข้อมูลเร็ว) เฟสถัดไปอาจย้ายรูปไปเก็บใน Supabase Storage
- ซิงก์ผ่านการดึงเป็นระยะ ไม่ใช่เรียลไทม์ตลอด ถ้าแก้พร้อมกันสองเครื่อง ฉบับที่แก้หลังสุดชนะ
- เช็กโควตาและเงื่อนไขแผนฟรีล่าสุดที่หน้าราคาของ Supabase (เช่น พื้นที่ฐานข้อมูล และการพักโปรเจกต์ที่ไม่มีคนใช้นาน)
