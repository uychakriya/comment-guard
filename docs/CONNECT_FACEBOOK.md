# Test with Facebook

## Part 1: create the Facebook Page

Use a new Page made only for testing, never a real shop's Page.

| Field | Copy this |
|---|---|
| Page name | **Daranikor Demo** |
| Other name ideas | Daranikor Fashion Test, Daranikor Clothing Demo |
| Category | Clothing (Brand) |
| Bio | Student project page for testing an AI comment checker. Nothing here is for sale. |

Create it at https://www.facebook.com/pages/create. If the name is refused, try another idea.

### Posts to publish

1. `TEST POST: New summer dresses just arrived, from $10. Sizes S to XL. Comment below! (Student AI project)`
2. `TEST POST: Which colour do you like more, white or pink? (Student AI project)`

## Part 2: create the Meta app

Meta changes these screens often, so button names may differ a little.

1. Open https://developers.facebook.com and sign up as a developer.
2. Choose **My Apps**, then **Create App**. Name it `Comment Checker Test`.
3. Choose the use case **Manage everything on your Page**.
4. Customize the use case and add these permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_read_user_content`
   - `pages_manage_engagement`
5. Leave the app in **Development** mode.
6. Under **App roles**, add the teammates who will write test comments. They must accept.

**Who should write the test comments?** Use a teammate who has a role on the app but is
**not an admin of the Page**. Facebook does not let you hide comments written by the Page or
its admins. In Development mode, comments from people without an app role may not reach the
backend.

## Part 3: connect it

1. Open https://developers.facebook.com/tools/explorer and select your app.
2. Add the four permissions above, press **Generate Access Token**, and select only your test
   Page. This token lasts an hour or two, so do the next step straight away.
3. Find the **App ID** and **App secret** in the app under **App settings > Basic**.
4. In Terminal, from the project folder:

   ```bash
   source .venv/bin/activate
   cd backend
   python facebook_setup.py
   ```

5. Paste the three values when it asks, and choose your test Page.
6. Restart the backend, then open http://localhost:3000/inbox/facebook. It should show the Page's name.
7. Copy the caption of the post you want to check, paste it in the Facebook inbox, and press
   **Scan this post**. No other post is scanned. Choose the post again after a restart.
   The Facebook inbox lists and counts only this post. It is empty after **Stop scanning**, and the
   comments come back when you scan the same post again.

**Keep secrets safe.** Never put the app secret or a token in a chat, a screenshot, a slide or
GitHub. The Page token is saved in `backend/.env`, which git ignores.

Comments already on the chosen post are checked too (the newest 50). To only
flag comments and never hide them automatically, set `FB_AUTO_HIDE=false` in `backend/.env` and
restart the backend.

## Part 4: test comments

| Comment | Expected |
|---|---|
| how much is the white dress? do you have size M? | Visible, needs a reply |
| My dress arrived in the wrong size, I want a refund. | Visible, needs a reply |
| love this dress 😍 | Visible |
| Check out my channel for free followers!!! | Hidden, spam |
| Win a free iPhone 17 now! Click link to claim. | Hidden, spam |
| you are so stupid, nobody wants you here | Hidden, toxic |
| ឯងជាមនុស្សល្ងង់ មិនគួរនៅទីនេះទេ។ | Hidden, toxic |

**A known mistake to show:** `My dress arrived with a hole, I want a refund.` is hidden as toxic,
because of the word "hole". Open the Inbox and press **Show it again**. This is why a
person still reviews what the AI flags.

New comments on the chosen post are checked every 15 seconds. To confirm that one is hidden, look at the post from
an account that is **not** the comment's author or their friend: Facebook still shows a hidden
comment to those people.

## If something goes wrong

| Problem | Try |
|---|---|
| Inbox says "not connected" | Run `facebook_setup.py`, then restart the backend |
| "No Pages found" | Generate the token again and tick your test Page |
| "Permissions error" on hiding | Check the four permissions, and that the comment is not from a Page admin |
| A comment never appears | Check that its post is the one being scanned. Its author needs a role on the app; stickers and photos are skipped |
| Token expired | Repeat Part 3 |
