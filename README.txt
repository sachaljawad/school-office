SCHOOL OFFICE
=============

Fee challans, fee collection, expenses, payroll, admissions, attendance,
exams and certificates for one school, in your web browser.


HOW TO START
------------
1. Keep this whole folder together (index.html plus the css and js folders).
   Put it somewhere safe, e.g. Documents\School Office.
2. Double-click  index.html . It opens in your browser.
   Use Google Chrome or Microsoft Edge (both are free).
3. Tip: in Chrome, press Ctrl+D to bookmark it, or right-click index.html >
   Send to > Desktop (create shortcut).

The app works without internet. Everything is saved on this computer
automatically.


FIRST-TIME SETUP (Setup tab)
----------------------------
- School & Challan: school name, logo, bank details, fee month, due date, fine.
- Fee Structure: each class's monthly fees, and which fees are charged
  only in some months (annual charges) or once (admission, security).
- Concessions: sibling discount, staff child, scholarships.
- Messages & Receipts: WhatsApp wording (English or Urdu).
- PIN & Backup: protect Finance and Payroll with a PIN.

Then add students in the Students tab (New admission, or Import Excel).


MONTHLY ROUTINE
---------------
1. Setup > School & Challan: change the fee month and dates.
2. Challans tab: Print / Save as PDF  (choose Landscape, A4, margins None,
   and tick Background graphics in the print window).
3. Finance > Fee Collection (or Home > Receive a fee payment) as parents pay.
4. Finance > Fee Collection > "Carry dues to Arrears" before next month.


KEEP YOUR DATA SAFE
-------------------
- Press the "Back up" button at the top of the screen regularly (the app
  reminds you). The first time, choose where to keep the backup file; after
  that every backup saves over that same one file, so there is nothing to
  clean up. Keep it on a USB drive, or use Setup > PIN & Backup > "Save a
  copy elsewhere" to make a one-off copy (e.g. to email to yourself).
- Clearing the browser's history / site data can erase the data on this
  computer. Restore from a backup if that happens.
- For a copy that is always kept online and shared between computers, set
  up Online Sync (below).


ONLINE SYNC (OPTIONAL, FREE)
----------------------------
Lets several computers use the same data, and keeps a copy online.
Follow the steps in Setup > Online Sync. You will need the file
supabase-setup.sql from this folder.

The owner puts the Supabase Project URL and publishable key into the file
config.js (open it with Notepad) just once. After that, staff only type
their email and password, and copies of this folder on other computers
already know the project. Every staff email must be both a user in Supabase
(Authentication > Users) AND listed in the members table (see the SQL file).


MOVING TO ANOTHER COMPUTER
--------------------------
Copy this folder to the new computer. Then either sign in to Online Sync,
or use Setup > PIN & Backup > Restore from a backup file.


UPGRADING FROM THE SINGLE-FILE VERSION
--------------------------------------
Open this folder's index.html in the same browser on the same computer.
Your students, settings and finance records are brought in automatically
the first time.
