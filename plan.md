# Deployment Workspace Walkthrough

I have successfully prepared your workspace for a **free, 24/7 deployment** to AWS using a single-container architecture.

## Changes Made

### 1. Unified Full-Stack Dockerfile
I deleted the old backend-only `Dockerfile` and created a brand new root [Dockerfile](file:///home/anmol/Documents/GitHub/TutorX/Dockerfile) that utilizes multi-stage builds:
- **Stage 1**: Pulls down Node.js, installs `frontend/` dependencies, and builds the Vite application into static files.
- **Stage 2**: Pulls down Python, installs `backend/` dependencies, copies the built static files from Stage 1 into the container, and runs your FastAPI `uvicorn` server.

### 2. FastAPI Static File Serving
I updated your [main.py](file:///home/anmol/Documents/GitHub/TutorX/backend/main.py) to mount the frontend `dist/` directory directly within FastAPI. 
- API calls still route normally.
- Any unrecognized path falls back to serving `index.html`. This ensures that **React Router** continues to work seamlessly without throwing 404 errors when a user refreshes a page on the live site!

## How to Deploy to AWS Elastic Beanstalk (Free Tier)

1. **Zip the repository**: 
   ```bash
   zip -r tutorx-deploy.zip . -x "*.git*" "*node_modules*" "*.venv*"
   ```
2. **Upload to AWS**: 
   - Go to AWS Elastic Beanstalk > Create Application.
   - Choose **Docker** as the platform.
   - Upload `tutorx-deploy.zip`.
3. **Important for Free Tier**: Ensure your environment is set to **Single Instance** and use `t2.micro` or `t3.micro`.
4. **Environment Variables**: Add your `GEMINI_API_KEY` in the Elastic Beanstalk configuration panel.

## Final Deliverable Checklist

Based on your assignment rubric, ensure you submit the following files to your portal:

1. **Submit Concept Note Modal**: 
   - Upload the `PRODUCT CONCEPT NOTE` PDF.
   - *Requirement*: Paste your live AWS URL somewhere in this document before converting/uploading.
2. **Submit Final Deliverable Modal**: 
   - Select "Presentation" or "Codes" as the category.
   - Upload the `TECHNICAL PROJECT REPORT` PDF.
   - *Requirement*: Paste your live AWS URL inside this report as well. 

Your workspace is fully prepped and ready for deployment!
