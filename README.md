# Sugarcoated website

Next.js + Payload CMS + PostgreSQL + Stripe.

## Run it

You need Node.js `^22.23.5`, `^24.22.3` or `>=26.13.1` (`engines` in `package.json`) and Docker.

1. `cp .env.example .env` and fill in the values (never commit `.env`)
2. `docker run -d --name sugar-db -e POSTGRES_PASSWORD=dev -p 5432:5432 postgres:17` creates the database. On later runs, start it again with `docker start sugar-db`.
3. `npm install`
4. `npm run seed` loads the current home page content and images. It only fills empty sections, so it never overwrites your edits.
5. `npm run dev`, then open `/admin` and create a login. Edit the Header, Footer and Home page there, and add products.

## Going live

- Payload only creates tables automatically outside production, and this repo has no migrations yet. `next start` (`npm start`) against an empty database makes every public page fail with a 500 error. The production database needs its tables first: run `npm run payload migrate:create`, commit the new files in `src/migrations`, then run `npm run payload migrate` against the production database on each deploy.
- Uploaded images are saved in `media/`, which is gitignored. It must be on persistent storage, or uploads are lost on the next deploy.
- The `Dockerfile` left over from the Payload starter template will not work as is (it needs `output: 'standalone'` in `next.config.ts`).

## Shop payments

1. `stripe listen --forward-to localhost:3000/api/stripe-webhook` (copy the `whsec_` value into `.env`)
2. Test a purchase at `/shop` with card 4242 4242 4242 4242

## Tests

The tests delete users, content and media records, so they only run against a database whose name ends in `_test`. Create it once:

    docker exec sugar-db createdb -U postgres sugar_test

Then:

    DATABASE_URL=postgres://postgres:dev@localhost:5432/sugar_test npm test

The browser tests also need port 3000 free (stop `npm run dev` first) and Playwright's browser (`npx playwright install chromium`). Test uploads go into the same `media/` folder as development.

`docker-compose.yml` is left over from the Payload starter template (it starts MongoDB) and is not used.
