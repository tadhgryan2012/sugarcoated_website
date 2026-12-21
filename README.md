# Sugarcoated website

Next.js + Payload CMS + PostgreSQL + Stripe.

1. cp .env.example .env and fill in the values (never commit .env)
2. docker run -d --name sugar-db -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:17
3. npm install
4. stripe listen --forward-to localhost:3000/api/stripe-webhook  (copy the whsec_ value into .env)
5. npm run dev, then open /admin, create a login and add a product
6. Test purchase at /shop with card 4242 4242 4242 4242
