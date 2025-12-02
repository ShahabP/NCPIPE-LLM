# LLM Troubleshooting Guide

## Current Status
✅ Backend code has been updated with `/modify-graph` endpoint
✅ Frontend has been updated with Modify Mode UI
✅ OpenAI API key is configured in `.env`

## Common Issues & Solutions

### Issue 1: "LLM doesn't work" - What to check:

#### A. Backend Server Not Running
**Symptom:** No response from API, connection refused

**Solution:**
```bash
# In terminal, activate venv and start server:
cd /Users/shahabpasha/Sonnet/ncpipe
source venv/bin/activate
python server/server.py
```

**Expected output:** Should see Sanic server banner on port 8000

#### B. Frontend Not Connected
**Symptom:** Requests fail, CORS errors in browser console

**Check:**
1. Open browser DevTools (F12 or Cmd+Opt+I)
2. Go to Console tab
3. Look for errors like:
   - `Failed to fetch`
   - `CORS policy`
   - `Network Error`

**Solution:** Make sure both frontend (port 3000) and backend (port 8000) are running

#### C. API Key Issues
**Symptom:** "LLM key not configured" or authentication errors

**Check:**
```bash
# Verify API key is set:
cat .env | grep OPENAI_API_KEY

# Should show: OPENAI_API_KEY=sk-proj-...
```

**Solution:** If missing or invalid, update `.env` file with valid key

#### D. Endpoint Not Found (404)
**Symptom:** `/modify-graph` returns 404

**Cause:** Old server code is still running

**Solution:**
```bash
# Kill old processes:
lsof -ti:8000 | xargs kill -9

# Restart server:
cd /Users/shahabpasha/Sonnet/ncpipe
/Users/shahabpasha/Sonnet/ncpipe/venv/bin/python server/server.py
```

#### E. LLM Returns Invalid JSON
**Symptom:** Error "LLM returned invalid JSON"

**Cause:** LLM didn't follow the schema

**Check server logs:** Look for the `raw_response` in the error message

**Solution:** The system prompt has been updated with detailed schema - restart server

## Step-by-Step Diagnosis

### Step 1: Check Backend
```bash
curl http://localhost:8000/health
# Expected: {"status":"ok","app":"NodePythonExecutor"}
```

### Step 2: Check Modify Endpoint Exists
```bash
curl -X POST http://localhost:8000/modify-graph \
  -H 'Content-Type: application/json' \
  -d '{"instruction": ""}'
# Expected: {"error":"Empty instruction"} (NOT 404!)
```

### Step 3: Test Chat Endpoint
```bash
curl -X POST http://localhost:8000/chat \
  -H 'Content-Type: application/json' \
  -d '{
    "message": "test",
    "nodes": [],
    "edges": [],
    "folder_path": ""
  }'
# Expected: JSON with "answer" field
```

### Step 4: Check Browser Console
1. Open http://localhost:3000
2. Open DevTools (F12)
3. Click Console tab
4. Try using the Assistant Panel
5. Look for red errors

## Quick Fix Commands

### Restart Everything:
```bash
# Terminal 1 - Backend
cd /Users/shahabpasha/Sonnet/ncpipe
lsof -ti:8000 | xargs kill -9 2>/dev/null
source venv/bin/activate
python server/server.py

# Terminal 2 - Frontend  
cd /Users/shahabpasha/Sonnet/ncpipe/client
npm start
```

### Test Modify Feature:
1. Go to http://localhost:3000
2. Click Pipeline Assistant panel (right side)
3. Click mode toggle: 💬 → 🔧
4. Type: "Add a test node"
5. Click "Modify"
6. Should see "✅ Graph modified successfully!"

## What to Tell Me

If still not working, please provide:

1. **What happens when you try?**
   - Do you see an error message?
   - Does nothing happen?
   - Does it freeze/load forever?

2. **Browser console errors:**
   - Open DevTools → Console
   - Copy any red errors

3. **Which mode are you in?**
   - Chat mode (💬) or Modify mode (🔧)?

4. **Backend server status:**
   ```bash
   curl http://localhost:8000/health
   ```
   What does this return?

## Files Modified
If you need to verify the implementation:
- `/server/server.py` - Line ~213: `/modify-graph` endpoint
- `/client/src/AssistantPanel.js` - Mode toggle and modify logic
- `/client/src/App.js` - Line ~899: `onGraphModified` callback

---

**Need more help?** Provide the specific error message or behavior you're seeing!
