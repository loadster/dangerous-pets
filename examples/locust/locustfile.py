"""
A Locust version of the shopping journey, for trying Loadster's Locust importer
(Scripts -> Create Script -> Import Script). Run it with Locust itself too:

    locust -f examples/locust/locustfile.py --host https://dangerouspetstore.dev
"""

import itertools

from locust import HttpUser, between, task

bot_numbers = itertools.count(1)


class PetShopper(HttpUser):
    wait_time = between(1, 3)

    def on_start(self):
        username = "bot%04d" % ((next(bot_numbers) - 1) % 9999 + 1)

        with self.client.post("/api/login", json={"username": username, "password": "dangerous"}, catch_response=True) as res:
            if res.status_code != 200:
                res.failure("Login failed with %s" % res.status_code)
                return

            self.client.headers["Authorization"] = "Bearer " + res.json()["token"]

    @task(3)
    def browse(self):
        self.client.get("/api/inventory", params={"q": "dragon"}, name="/api/inventory?q=[term]")
        self.client.get("/api/pets/bearded_tiger")

    @task(1)
    def adopt(self):
        self.client.post("/api/bag", json={"id": "mad_doge"})

        with self.client.post("/api/orders", json={"shipping": "hand_delivery", "insurance": "none"}, catch_response=True) as res:
            if res.status_code != 201:
                res.failure("Checkout failed with %s: %s" % (res.status_code, res.text[:200]))
            elif not res.json().get("orderNumber", "").startswith("DP-"):
                res.failure("No order number in the response")
