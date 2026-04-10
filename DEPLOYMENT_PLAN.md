# Deployment Plan (Frontend + Backend)

This project is prepared for a split deployment:

- Frontend: Vercel (recommended) or Netlify
- Backend API: Render
- Database: Neon PostgreSQL

## 1) Where To Deploy What

### Frontend (client)

Deploy `client/` to Vercel.

- Build command: `npm run build`
- Output directory: `dist`
- Required env vars: use `client/.env.example`

### Backend (server)

Deploy `server/` to Render.

- Build command: `pip install -r requirements.txt && python manage.py collectstatic --noinput && python manage.py migrate`
- Start command: `gunicorn ecommerce.wsgi:application --bind 0.0.0.0:$PORT`
- Required env vars: use `server/.env.example`

### Database

Use Neon PostgreSQL and set `DATABASE_URL` on Render.

## 2) Security Requirements Before Go-Live

1. Rotate Firebase service-account key that was previously committed.
2. Ensure `SECRET_KEY` is set in hosting env and not in source code.
3. Keep `DEBUG=False` in production.
4. Set production `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, and `CSRF_TRUSTED_ORIGINS`.
5. Keep `.env` files untracked.

## 3) Platform Config Added

- `client/vercel.json` for SPA routing rewrites.
- `client/netlify.toml` and `client/public/_redirects` for Netlify SPA routing.
- `server/Procfile` for process declaration.
- `render.yaml` for Render blueprint deployment.

## 4) Backend Environment Variables (Production)

Minimum required:

- `DEBUG=False`
- `SECRET_KEY=<secure-random-value>`
- `DATABASE_URL=<postgres-url>`
- `ALLOWED_HOSTS=<your-render-domain>`
- `CORS_ALLOWED_ORIGINS=https://<your-vercel-domain>`
- `CSRF_TRUSTED_ORIGINS=https://<your-vercel-domain>,https://<your-render-domain>`
- `FRONTEND_BASE_URL=https://<your-vercel-domain>`
- `EMAIL_ACTION_BASE_URL=https://<your-render-domain>`
- `FIREBASE_SERVICE_ACCOUNT_JSON=<json-string>` or secure equivalent

## 5) Frontend Environment Variables (Production)

- `VITE_API_BASE_URL=https://<your-render-domain>/api`
- Firebase client values from your Firebase project

## 6) Verification Checklist

Run before announcing deployment:

1. Backend: `python manage.py check --deploy`
2. Backend: `python manage.py test`
3. Frontend: `npm run build`
4. Verify login, product list, cart, checkout, admin pages, and image loads
5. Verify direct URL refresh works for SPA routes (no 404 on refresh)

## 7) Suggested Rollout

1. Deploy backend to Render + connect Neon DB.
2. Set backend env vars and verify `/api/health/`.
3. Deploy frontend to Vercel using backend API URL.
4. Share URLs with stakeholder for monitoring.
