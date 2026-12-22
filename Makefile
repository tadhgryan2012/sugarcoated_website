# Sets up and runs the site on your own computer. See "Run it" in README.md.
.PHONY: start stop seed

start:
	node scripts/start.mjs

stop:
	node scripts/start.mjs stop

# Adds content that is missing, including anything you deleted.
seed:
	npm run seed
