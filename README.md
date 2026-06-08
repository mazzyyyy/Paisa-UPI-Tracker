<div align="center">

# ₹ Paisa

### Track every rupee, effortlessly.

A smart UPI transaction tracker that parses your bank SMS messages, categorizes spending with AI, and gives you a beautiful analytics dashboard — all in your browser.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-paisa--upi--tracker.vercel.app-6366f1?style=for-the-badge&logo=vercel&logoColor=white)](https://paisa-upi-tracker.vercel.app)

</div>

---

## 🔍 What is Paisa?

Paisa is a privacy-first UPI transaction tracker built for India. Paste your bank SMS messages, and Paisa automatically parses transaction details (amount, merchant, UPI ID, date), categorizes them using **Gemini AI**, and presents everything in a stunning analytics dashboard. Get AI-powered spending insights, export your data as CSV, and understand where every rupee goes — without connecting your bank account.

---

## ✨ Features

| Feature | Description |
|---|---|
| **📱 SMS Parsing** | Paste raw bank SMS — Paisa extracts amount, merchant, UPI ID, date, and direction (debit/credit) using 9+ regex patterns covering all major Indian banks |
| **🧠 AI Categorization** | Gemini AI automatically categorizes transactions into Food & Dining, Travel, Shopping, Bills, Entertainment, Health, Education, Investments, and Others |
| **💡 AI Insights** | Groq-powered (Llama 3.3 70B) personalized spending analysis — get 4 actionable insights about your financial habits with one click |
| **📊 Analytics Dashboard** | Interactive charts powered by Recharts — donut chart for category breakdown, area chart for daily spending trends, bar chart for top merchants |
| **📋 Transaction History** | Full searchable, filterable transaction table with pagination — filter by date range, direction, category, and UPI app |
| **📥 CSV Export** | Export filtered transactions as a `.csv` file for spreadsheets or further analysis |
| **📲 Multi-UPI Support** | Detects GPay, PhonePe, Paytm, BHIM, and other UPI apps from VPA addresses |
| **🔐 Auth & Security** | Supabase authentication — each user's data is isolated and protected with Row Level Security |
| **🌙 Dark Theme** | Premium dark UI with glassmorphism, gradients, and smooth micro-animations |

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite |
| **Styling** | Tailwind CSS 4 |
| **Backend / DB** | Supabase (PostgreSQL + Auth) |
| **Charts** | Recharts |
| **AI Categorization** | Google Gemini API (gemini-2.0-flash) |
| **AI Insights** | Groq API (Llama 3.3 70B Versatile) |
| **Date Utils** | date-fns |
| **Deployment** | Vercel |

---

## 🚀 Getting Started

### Prerequisites

- Node.js 20+ 
- A [Supabase](https://supabase.com) project
- [Gemini API key](https://aistudio.google.com/apikey)
- [Groq API key](https://console.groq.com/keys)

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/your-username/paisa-upi-tracker.git
cd paisa-upi-tracker

# 2. Install dependencies
npm install

# 3. Create environment file
cp .env.example .env
```

### Environment Variables

Create a `.env` file in the root directory:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_GEMINI_API_KEY=your_gemini_api_key
VITE_GROQ_API_KEY=your_groq_api_key
```

### Run Locally

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Build for Production

```bash
npm run build
npm run preview
```

---

## 📸 Screenshots

> *Screenshots coming soon — check out the [live demo](https://paisa-upi-tracker.vercel.app) in the meantime!*

<!-- 
Add screenshots here:
![Dashboard](./screenshots/dashboard.png)
![Transactions](./screenshots/transactions.png)
![Upload](./screenshots/upload.png)
-->

---

## 📁 Project Structure

```
src/
├── pages/
│   ├── Dashboard.jsx      # Analytics dashboard with charts & AI insights
│   ├── Transactions.jsx   # Full transaction history with search/filter
│   ├── Upload.jsx          # SMS upload & AI categorization
│   └── Login.jsx           # Authentication page
├── hooks/
│   └── useAuth.js          # Supabase auth state hook
├── lib/
│   ├── supabase.js         # Supabase client
│   ├── smsParser.js        # SMS regex parser (9+ patterns)
│   └── categorize.js       # Gemini AI categorization
├── App.jsx                 # Router & protected routes
├── main.jsx                # Entry point
└── index.css               # Design system & animations
```

---

## 🗄️ Supabase Table Schema

```sql
CREATE TABLE transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) NOT NULL,
  amount DECIMAL NOT NULL,
  direction TEXT NOT NULL,          -- 'debit' or 'credit'
  merchant_name TEXT,
  merchant_vpa TEXT,
  upi_app TEXT,                     -- 'GPay', 'PhonePe', 'Paytm', etc.
  bank_name TEXT,
  account_last4 TEXT,
  upi_ref TEXT,
  raw_sms TEXT,
  transacted_at TIMESTAMPTZ,
  ai_category TEXT,                 -- AI-assigned category
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

-- Users can only access their own transactions
CREATE POLICY "Users can view own transactions"
  ON transactions FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own transactions"
  ON transactions FOR INSERT WITH CHECK (auth.uid() = user_id);
```

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<div align="center">

**Made with ❤️ by [Mohamed Marzuk J](https://github.com/your-username)**

*If you found this useful, consider giving it a ⭐!*

</div>
