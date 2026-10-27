# Change support phone to 580-217-8444

The old number appears in only two places, and every page reads from them.

1. `src/lib/plans.ts`
   - SUPPORT_PHONE → `580-217-8444`
   - SUPPORT_PHONE_TEL → `tel:+15802178444`
   - SUPPORT_PHONE_SMS → `sms:+15802178444`
2. `src/routes/__root.tsx` structured data: telephone → `+1-580-217-8444`

The footer, contact page, call/text buttons, and all legal pages pick up the new number on their own. Afterwards, search again to confirm the old number is gone.
