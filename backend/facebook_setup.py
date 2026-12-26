"""Connects your Facebook Page. Run it once:  python facebook_setup.py

It asks for three values from your Meta app, gets a longer-lasting Page token and saves it
in backend/.env. The app secret is used once and never saved.
See docs/CONNECT_FACEBOOK.md for where to find each value.
"""

import os
import re
import sys
from getpass import getpass
from pathlib import Path

from facebook import FacebookError, call

ENV = Path(__file__).resolve().parent / ".env"


def ask(prompt, looks_right, hint, hidden=True):
    """Asks until the value has the right shape. Says how long it was, never what it was."""
    while True:
        value = (getpass if hidden else input)(prompt).strip()
        if looks_right(value):
            print(f"  OK, received {len(value)} characters.")
            return value
        print(f"  That does not look right: received {len(value)} characters. {hint}")


def main():
    print("What you paste for the secret and the token stays invisible. That is normal.\n")
    app_id = ask("App ID: ", str.isdigit, "It has only numbers.", hidden=False)
    secret = ask(
        "App secret: ",
        lambda v: re.fullmatch(r"[0-9a-f]{32}", v),
        "It has 32 letters and numbers. Click Show in App settings > Basic before you copy it.",
    )
    short_token = ask(
        "User access token: ",
        lambda v: len(v) > 50 and v.isalnum(),
        "It is one long text that usually starts with EAA. Use the copy icon in the Explorer.",
    )

    token = call(
        "GET",
        "oauth/access_token",
        None,
        params={
            "grant_type": "fb_exchange_token",
            "client_id": app_id,
            "client_secret": secret,
            "fb_exchange_token": short_token,
        },
    )["access_token"]
    pages = call("GET", "me/accounts", token, params={"fields": "id,name,access_token"})["data"]
    if not pages:
        sys.exit("No Pages found. Create the token again and select your test Page.")

    for i, page in enumerate(pages, 1):
        print(f"  {i}. {page['name']}")
    choice = input("Which Page number is your TEST Page? ").strip()
    if not choice.isdigit() or not 1 <= int(choice) <= len(pages):
        sys.exit("That number is not in the list. Run this again.")
    page = pages[int(choice) - 1]

    # Created readable by this user only, because the token controls the Page.
    ENV.unlink(missing_ok=True)
    with os.fdopen(os.open(ENV, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
        f.write(f"FB_PAGE_ID={page['id']}\nFB_PAGE_TOKEN={page['access_token']}\nFB_AUTO_HIDE=true\n")
    print(f"\nConnected to {page['name']}. Restart the backend to start checking comments.")


if __name__ == "__main__":
    try:
        main()
    except FacebookError as err:
        sys.exit(str(err))
