# Flathub website backend

This is the fastapi based backend for https://www.flathub.org
Not the backend for flathub itself. Go here, if you're looking for that https://github.com/flathub-infra/ is your best bet.

## Permission rules

Permission rules support destination-only matching and exact transitions. Destination-only
rules retain their existing behavior for added entries and bus-policy increases. Exact
transitions specify `before` and `value`; a null endpoint means absent, not a wildcard.
They can approve or reject additions, removals, and replacements such as read-write to
read-only filesystem access. Every changed entry needs approval coverage, and a matching
rejection takes precedence. Preview rules before saving or applying them to pending reviews.

## Development

### Prerequisites

- Docker
- Docker-compose

### Running

Start the database:

```bash
docker compose up
```

You need to seed the database:

```bash
curl -X POST localhost:8000/update
```

Additionally, you may want to update the statistics:

```bash
curl -X POST localhost:8000/update/stats
```

If you perform any transactions which need funds transferring to vendors
then you should:

```bash
docker compose exec backend python -m utils.process_pending_transfers
```

Stop the previous payout job before upgrading, apply the database migrations,
then run this command from a private scheduler. Claims move atomically from the
pending queue to `stripetransferdelivery`, so an older worker cannot resend them.
`confirmed` records contain the provider transfer ID. `retry` means Stripe
rejected the payment for insufficient funds; the worker retries after one hour.
For `rejected`, correct the cause and mark the delivery `retry` only after
confirming non-delivery. The worker retries `unconfirmed` records after one
hour. Before every repeat attempt it looks for a provider transfer with the
matching `flathub_transfer_id` metadata and records that transfer as
`confirmed` instead of sending another. Monitor `unconfirmed` records that
persist: they mean Stripe was unreachable.
Stop all workers and reconcile and archive delivery history before downgrading
the schema. Never copy confirmed or unresolved deliveries into the pending queue.

If you change any files, the server should restart and you should be able to see the changes.

If you want to explore the endpoints, you can use the UI:
https://localhost:8000/docs

### Development

```bash
uv venv
uv sync
source .venv/bin/activate
```

This should allow code completion and type checking to work, if you setup the interpreter in your IDE.

### Accessing redis

You can use a redis tool of your choice to interact with the database.
Just connect to localhost:6379.

### Running PostgreSQL tests locally

Set `TEST_DATABASE_URL` to a disposable PostgreSQL database to run database
tests. Apply migrations to the same database first. For example, from `backend`:

```bash
export TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/flathub_test
DATABASE_URL="$TEST_DATABASE_URL" uv run alembic upgrade head
DATABASE_URL="$TEST_DATABASE_URL" DATABASE_REPLICA_URL="$TEST_DATABASE_URL" \
  uv run pytest tests/test_favorites.py
```

Without `TEST_DATABASE_URL`, pytest skips tests that require this database.

### Running smoke tests locally

Smoke tests are executed against non-production data for reproducibility. To
reproduce CI setup, first recreate the environment:

```

docker compose down -v
docker compose --env-file .env.ci up --build

```

After that finishes, execute the helper script:

```

bash tests/run_tests.sh

```

Or update the snapshots via:

```
bash tests/update_snapshots.sh
```

## How to make changes to the SQL database schema

Making a change to the database schema in `models.py` will require a database migration.

If you want to update the models, first make the change in `models.py` and then
prepare and run a migration. You should ensure that any model change is committed
along with its migration so that the two do not get out of sync.

Once you have made your `models.py` change:

1. Prepare your migration with:

   ```bash
   docker compose run backend alembic revision --autogenerate -m "Title of migration"
   ```

````

If the command ran successfully, a new file will be created under `alembic/versions`.

2. Run the migration after the file has been created via
   ```bash
   docker compose run backend alembic upgrade head
   ```
   This will update your local database.

## Coping with changes others have made

The docker file is set to run migrations when the `backend` container starts, so if you
pull changes and they contain migrations, you can either run step 2 above, or else
simply stop and restart the `backend` container.

## Resetting the database

If you encounter any issues with the database and migrations, then to save yourself time and frustration it might be better to reset your Docker environment with

```bash
docker compose down --volumes
```

After that, using `docker compose up` will download and give you a fresh start from the last working migration.

After these changes, it's possible that the endpoint will need an update. To do this, open another terminal session and run

```bash
curl -X POST localhost:8000/update
```

## Dependency changes

If there's an update in `pyproject.toml` or `uv.lock`, this means the dependencies have changed and the container needs to be rebuilt.

To do this, you run:

```bash
docker compose up --build
```

## Search

If you're running this locally, you can use http://localhost:7700/ to test the search.

## Stripe

If you want to use the parts of the backend which use Stripe, e.g. for testing vending
or other aspects of the UI which might need wallet access, then you will need to
launch the backend with Stripe credentials. Here is how to go about setting up a
suitable account with Stripe, and then preparing credentials for use.

### Setting up a development Stripe account

1. Visit <https://dashboard.stripe.com/login> and choose the "Sign-up" link.
2. Create an account and choose the US as your country.
3. Wait for the verification email and use it to verify your account.
4. Stripe will first ask you to activate payments - skip this.
5. Navigate to the 'Connect' page (it may be under a 'More' option).
6. Fill out the 'Complete your platform profile' section, with options:
   1. Select 'Other' and Continue
   2. Select 'From your platform's website or app' and Continue
   3. Select 'Both your platform's name and the seller/service provider's name' and Continue
   4. Select 'Your platform' and Continue, then Submit
7. Once that submits, click the 'Connect settings' link near the top of the page.
8. Scroll down to 'Branding' section:
   1. Complete the business name and icon fields.
   2. Remember to use the 'Save branding changes' button.
9. Navigate to the 'Payments' page and create a $100 top-up.
   1. This seeds the account balance with some buffer to cover pay outs.
   2. At time of writing, top-ups require using the API: <https://stripe.com/docs/api/topups/create>.
   3. Alternatively you can use the test card details from <https://stripe.com/docs/testing> to
      make a payment and wait for the amount to become available to pay out.

This account will now be usable for testing payment and application vending workflows in local development.

### Acquiring your Stripe keys

1. Return to 'Home' of the dashboard, and then ensure test mode is turned on
2. On the RHS there's a 'For developers' section, it should mention test mode
3. Click on the Publishable key to copy it, paste it into your notes.
   This is STRIPE_PUBLIC_KEY
4. Click on the Secret key once to reveal, and a second time to copy, paste it into your notes.
   This is STRIPE_SECRET_KEY

To acquire your webhook key, you can use the stripe CLI tool. Install it
and then run `stripe login` - complete the login in your browser and the CLI
should succeed. Next run `stripe listen` and it will give you your webhook secret.
This is STRIPE_WEBHOOK_KEY.

If you want webhooks to make it from the testing into the backend then run:

```bash
stripe listen --forward-to localhost:8000/wallet/webhook/stripe
```

### Running the website with the right keys

In the backend directory you can run `env STRIPE_PUBLIC_KEY=... STRIPE_SECRET_KEY=...
STRIPE_WEBHOOK_KEY=... docker compose up --build`

When everything has started, if you visit <http://localhost:8000/docs> you will
see mention of Stripe if things are working properly.
````
