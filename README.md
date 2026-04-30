รายชื่อสมากชิกกลุ่ม
นายสุริยา ถือนิล 67700300
นายทศพล ปุนไธสง  67707076
นางสาวนัสรีน โสภาวัจน์ 67706499
นางสาวนงภัคษร แจ่มจำรัส 67705141


# Meeting Room Booking Automation System

## Project Overview
ระบบจองห้องประชุมอัตโนมัติ พัฒนาโดยใช้ Google Apps Script ร่วมกับ n8n Workflow Automation เพื่อช่วยจัดการการจองห้องประชุม ลดการทำงานซ้ำ และแจ้งเตือนผู้เกี่ยวข้องโดยอัตโนมัติ

## Problem
เดิมการจองห้องประชุมต้องตรวจสอบตารางเอง และอาจเกิดปัญหาจองซ้ำ หรือแจ้งข้อมูลไม่ครบถ้วน

## Solution
ระบบนี้ช่วยให้ผู้ใช้สามารถกรอกข้อมูลการจองห้องประชุมผ่านหน้าเว็บหรือฟอร์ม จากนั้นระบบจะบันทึกข้อมูล ตรวจสอบรายการ และส่งแจ้งเตือนอัตโนมัติผ่าน Workflow

## Tools Used
- n8n
- Google Apps Script
- Google Sheets
- Webhook
- Email / Notification

## Workflow Process
1. ผู้ใช้กรอกข้อมูลการจองห้องประชุม
2. Google Apps Script รับข้อมูลจากหน้าเว็บ
3. บันทึกข้อมูลลง Google Sheets
4. ส่งข้อมูลไปยัง n8n Webhook
5. n8n ตรวจสอบข้อมูลการจอง
6. ส่ง Email หรือ Notification แจ้งเตือนผู้เกี่ยวข้อง
7. บันทึกสถานะการทำงานของระบบ

## n8n Workflow
ไฟล์ Workflow อยู่ที่:

```text
n8n-workflow/meeting-room-booking-workflow.json
