# Sets up and runs the site on your own computer. See "Run it" in README.md.
.PHONY: start stop seed storage storage-off sample sample-off

start:
	node scripts/start.mjs

stop:
	node scripts/start.mjs stop

# Keeps pictures and files in a storage container of their own, as on a live server.
storage:
	node scripts/start.mjs storage

# Brings them back to the folders beside the site.
storage-off:
	node scripts/start.mjs storage-off

# Adds made-up customers, orders and products, to look around. The database has to be running.
sample:
	npm run sample

# Takes them away again.
sample-off:
	npm run sample:remove

# Adds content that is missing, including anything you deleted.
seed:
	npm run seed
