# 📄 PDFy – ChatPDF-like AI App

**PDFy** is an AI-powered PDF understanding tool, allowing users to upload documents and ask questions about them — powered by Python-based ML, BullMQ for background processing, Redis, and a modern web stack.

---

## 📁 Folder Structure

```text
pdfy/
├── client/                 # Next.js frontend + Prisma
│   ├── .env                # Environment variables (DB URL etc.)
│   └── ...                 # Other client files and folders
│
├── server/                 # Node.js backend + BullMQ
│   ├── server.js           # Main Express server
│   ├── worker.js           # BullMQ worker for processing jobs
│   ├── python/             # ML model service using Flask
│   │   ├── app.py
│   │   ├── model files     # Your trained model and related files
│   │   └── requirements.txt
│   └── .env                # API keys, Cloudinary, etc.
│
└── README.md               # You're here
```

---

## ⚙️ Tech Stack

| Layer       | Tech                      |
|------------|---------------------------|
| Frontend   | Next.js                   |
| Backend    | Node.js + Express         |
| Queue      | Redis + BullMQ            |
| ML Model   | Python + Flask            |
| Database   | Prisma + PostgreSQL       |
| Storage    | Cloudinary                |

---

# 🚀 Local Development Setup

### ✅ Step-by-Step Guide

---

### 1. Clone the Repository

```bash
git clone https://github.com/Anakvyas/PDFy.git 
cd pdfy

```
### 2. Start Redis via Docker (Required for BullMQ)
Make sure Docker is installed and running.

``` 
docker run -itd -p 6379:6379 redis 
```
This will run Redis in the background on port 6379.

### 3. Set Up Python ML Server

```
cd server/python
python -m venv venv
source venv/bin/activate      # For Windows: venv\Scripts\activate
pip install -r requirements.txt
python app.py

```

### 4. Start Node.js Backend Server & Worker
Open two terminals:
## Terminal 1 – Start Express Server

```
cd server
node server.js

```

## Terminal 2 – Start BullMQ Worker

```
cd server
node worker.js

```

### 5. Start Next.js Frontend
```

cd client
npm install
npm run dev

```

Your app will be available at: http://localhost:3000

#### 🔐 Environment Variables
Create the following .env files (add them to .gitignore):

## client/.env.local
```
NEXT_PUBLIC_API_URL=http://localhost:3001   # the Express server
```

## server/.env
```
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
GOOGLE_API_KEY=your_google_api_key
# optional
GEMINI_MODEL=gemini-2.5-flash
FLASK_URL=http://127.0.0.1:5000
REDIS_URL=redis://127.0.0.1:6379
RUN_WORKER=true        # run the BullMQ worker inside server.js (then skip `node worker.js`)
```

> Voice input uses the browser's Web Speech API — use Chrome, Edge or Safari.


## 🧠 Features

* Upload and parse PDFs

* Ask questions based on the document

* Background processing via BullMQ

* ML model powered Q&A (Flask)

* Real-time updates and job status

* Cloudinary file storage


## 🧪 Testing
Ensure Redis container is running:

```
docker ps
```

You should see a Redis container with port 6379 exposed.

Visit: http://localhost:3000

Upload a PDF and ask questions


## 🙌 Contributing

We welcome contributions! To get started:

- **Fork the repo**

- **Create a feature branch**

  ```bash
  git checkout -b feature/your-feature
  ```

- **Commit your changes**

  ```bash
  git commit -m "Add your feature"
  ```

- **Push your branch**

  ```bash
  git push origin feature/your-feature
  ```

- **Open a Pull Request** on GitHub


## 🧾 License
 MIT License


## 🌍 Deployment (Vercel + Render)

**Backend → Render** (`render.yaml` Blueprint): Render dashboard → **New → Blueprint** → select this repo. It creates:

| Service | What | Notes |
|---|---|---|
| `pdfy-redis` | Key Value (Redis) | BullMQ queue, `noeviction` |
| `pdfy-ai` | Flask + gunicorn | needs `GOOGLE_API_KEY` |
| `pdfy-api` | Express + worker in one process (`RUN_WORKER=true`) | needs `CLOUDINARY_*`, `FLASK_URL` = public URL of `pdfy-ai` |

**Frontend → Vercel**: import the repo, set **Root Directory** to `client`, add env var
`NEXT_PUBLIC_API_URL=https://<your pdfy-api>.onrender.com`, deploy.

Free-tier caveats: services sleep after ~15 min idle (first request takes ~1 min), and Chroma
vector stores live on the instance's temporary disk, so uploaded documents are forgotten after a restart.