# Spotify Player Widget

This is a simple Spotify player widget built with Electron. It displays current track information, allows the user to control their Spotify playback and the colors of the UI change based on the album colors of the currently playing song using the `color-thief` library.

### Features

- Allows the connection of a Spotify account to control playback (authentication required).
- Display current track information.
- Controls Spotify playback (play, pause, next, previous).
- Includes a progress bar to track the playback progress of the song.
- Displays selected colors from the album art of the currently playing song.

### Screenshots

Here are some screenshots of the widget

<img src="./assets/default_state.png" alt="Default state" width="518" style="margin: 10px 0;"/>

<img src="./assets/ditto.png" alt="Song playing ditto" width="518" style="margin: 10px 0;"/>

<img src="./assets/night_crawling.png" alt="Song playing night crawling" width="518" style="margin: 10px 0;"/>

<img src="./assets/london_loves.png" alt="Song playing london loves" width="518" style="margin: 10px 0;"/>

### Setup

1. Clone the repository

   ```

   git clone https://github.com/crystalduran/electron-now-playing-widget.git)
   cd electron-now-playing-widget

   ```

2. Install dependencies

   ```

   npm install

   ```

3. Set up your Spotify Developer app

   - Go to the Spotify Developer Dashboard
   - Create a new app if you don't have one already
   - Copy your `CLIENT_ID` from the app settings
   - In the "Redirect URIs" section, add the following URI:

     ```

     http://127.0.0.1:8888/callback

     ```

   - Under "Which API/SDKs are you planning to use?", select **Web API**.

   The widget logs in with the Authorization Code flow with PKCE, so it only needs the `CLIENT_ID` (no client secret). Spotify turned off the old Implicit Grant flow and custom-scheme redirect URIs on 27 November 2025.

   If port 8888 is taken on your machine, pick another one, register `http://127.0.0.1:<port>/callback` instead and add `REDIRECT_PORT=<port>` to the `.env` file.

4. Set up environment variable for the `CLIENT_ID`

   - Create a `.env` file in the project root
   - Add your `CLIENT_ID` to the `.env` file like so:

     ```

     CLIENT_ID=your-spotify-client-id

     ```


5. Run the app with

   ```

   npm start

   ```

### Notes

- The app uses the Spotify Web API and requires authorization for accessing playback data.
- The session is kept between launches and the access token is refreshed automatically, so you only connect once.
- The REDIRECT_URI in the app is set to spotify-desktop-controller://callback. Make sure it's configured in your Spotify Developer Dashboard as well.
