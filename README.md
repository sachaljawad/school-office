# School Office

A free, offline-first web app for a small school: **fee challans, fee collection, expenses, payroll, admissions, attendance, exams and certificates**, all in the browser.

I built it in a day for my family's village school, where challans were typed by hand in Word every month and the accounts lived in a handwritten khata register.

![Printable fee challans](screenshots/challans.png)

| Dashboard | Finance |
|---|---|
| ![Home](screenshots/home.png) | ![Finance](screenshots/finance.png) |

*All screenshots use made-up demo data.*

## Features
- Print fee challans (bank, school and student copies) for the whole school in one click
- Record payments, part payments and arrears; WhatsApp fee reminders
- Expenses, daily cash, monthly reports and charts
- Payroll with payslips, advances and attendance-based deductions
- Month end in one step: **Start next month** adds every unpaid fee to Arrears and moves the fee month, issue date and due date forward
- **Print blank challan**: a challan with the school's logo, bank details and fee headings, to fill in by hand when the computer or printer is not available
- Earlier months' challans can be reprinted exactly as issued, stamped **PAID** or **CARRIED FORWARD**
- Correct an issued challan in any earlier month: fix wrong fee amounts or wrongly entered payments. Advances and arrears on later challans are worked out again, the student table can be fixed at the same time, and revised challans can be printed
- Advance fees: record money paid ahead for any student (with a receipt); it is taken off their next challans automatically
- Part salary payments: pay less than the full salary and the balance is carried to next month as arrears, shown on the salary sheet, payslip and change log
- Change log with password-protected **Undo to here**: roll back a change and everything after it; every undo is kept in a separate Undo history
- Attendance, exams with result cards, certificates and ID cards
- **Works offline** and installs as a desktop or phone app (PWA)
- Optional online sync across computers using a free Supabase project

No framework, no build step for the app itself: plain HTML, CSS and JavaScript.

## Run it locally
Open `index.html` in Chrome or Edge. Data is saved in the browser. Use the **Back up** button regularly.

## Deploy with online sync (Cloudflare Pages + Supabase)
1. Create a free Supabase project and run `supabase-setup.sql` in the SQL Editor (put your staff email in STEP 3). Create each staff user under *Authentication > Users*.
2. In Cloudflare Pages, connect this repository with:
   - **Build command:** `node build.js`
   - **Build output directory:** `dist`
   - **Environment variables:** `SUPABASE_URL` and `SUPABASE_KEY` (use the **publishable** key, never the secret key)
3. Deploy. `build.js` writes `config.js` at deploy time, so no private values are stored in the repo.

Data is protected by the staff login, the `members` list and Supabase row-level security (see the SQL file).

## Data safety
- A computer that has no school data and has never signed in is locked behind a sign-in screen until it has downloaded the school's records from the internet. Blank defaults can never be uploaded over real data.
- Nothing is uploaded from a computer until its first sign-in has finished downloading (or safely uploading) the school's data.
- Replacing the online data with one computer's data needs a typed confirmation.
- `supabase-setup.sql` (STEP 4) keeps the previous version of every changed record in `docs_history`, so mistakes can be recovered from the Supabase dashboard.
- After the first sign-in the app works fully offline; changes upload automatically when the internet returns.
- Undo points are saved online with the rest of the data, so a change made on one computer can be undone from any other computer signed in to the same account. The app downloads the latest changes before undoing and uploads the undo straight away.

## Local development with sync
Copy `config.example.js` to `config.js`, fill in the two values, and open `index.html`. `config.js` is git-ignored.

## License
Add the license of your choice (for example MIT) as a `LICENSE` file.
