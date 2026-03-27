# Change Password Feature Implementation
Status: In Progress 🚀

## Approved Plan Steps

### 1. Backend Changes ✅ [PENDING]
- [ ] Edit `server/ecommerce/emails.py`: Add `send_password_reset_email`
- [ ] Edit `server/ecommerce/views.py`: Add `request_password_reset` view
- [ ] Edit `server/ecommerce/urls.py`: Add URL pattern
- [ ] Create `server/templates/emails/password_reset.html`

### 2. Frontend Changes ✅
- ✅ Edit `server/ecommerce/emails.py`: Add `send_password_reset_email`
- ✅ Edit `server/ecommerce/views.py`: Add `request_password_reset` view
- ✅ Edit `server/ecommerce/urls.py`: Add URL pattern
- ✅ Create `server/templates/emails/password_reset.html`
- ✅ Edit `client/src/services/api.ts`: Add `requestPasswordReset`
- ✅ Edit `client/src/components/ProfileInfo.tsx`: Add button, modal logic, handler

### 3. Testing & Verification [PENDING]
- [ ] Test backend endpoint (`curl -H "Authorization: Bearer <token>" -X POST http://localhost:8000/api/auth/password-reset/`)
- [ ] Test frontend flow (npm run dev → Profile → Change Password)
- [ ] Verify email delivery (check inbox/spam, server logs)
- [ ] Mark complete

**All code changes complete! Ready for testing.**

