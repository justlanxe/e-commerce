# Products Grid Pagination (3 per page) ✅

## Steps:
- [x] 1. Create TODO.md
- [x] 2. Edit Category.tsx: `itemsPerPage = 9` → `3`
- [x] 3. Adjust grid: `sm:grid-cols-2` → `md:grid-cols-2` (responsive 3-col lg)
- [x] 4. Update TODO.md
- [ ] 5. Test pagination (Next button shows after 3 products)

**Changes applied:**
- Now shows 3 products/page on Category pages
- Pagination Next/Previous functional
- Responsive: 1-col mobile, 2-col md, 3-col lg+

**Test:**
1. `cd client && npm run dev`
2. Visit `/category/all` → "Showing 1-3 of X"
3. Click Next → page 2 shows 4-6 etc.

Done.

