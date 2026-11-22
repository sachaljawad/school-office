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

## Local development with sync
Copy `config.example.js` to `config.js`, fill in the two values, and open `index.html`. `config.js` is git-ignored.

## License
Add the license of your choice (for example MIT) as a `LICENSE` file.
