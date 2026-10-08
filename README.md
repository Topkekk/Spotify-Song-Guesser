# Spotify Song Guesser

The **Spotify Song Guesser** is a browser-based music quiz. After signing in with Spotify, players select their own playlists or saved favorite songs and try to identify tracks from a short, randomly selected excerpt.

The faster a correct answer is submitted, the more points are awarded. After each round, the song is revealed and automatically played from the beginning. At the end of the game, an overview shows all songs, submitted answers, and whether each answer was correct.

## Features at a Glance

- Spotify sign-in using OAuth 2.0 with PKCE
- Selection of owned playlists and saved favorite songs
- Exclusion of local and unplayable tracks
- Selectable excerpt length:
  - 5 seconds
  - 10 seconds
  - 20 seconds
- Selectable number of rounds: 5, 10, or 15 songs
- Two game modes:
  - **Type an answer** with suggestions from the selected songs
  - **Multiple choice** with four answer options
- Random selection of songs and random excerpt start positions
- Up to three attempts in typing mode
- Pause, resume, and replay controls for the excerpt
- Time-based scoring with a multiplier for shorter excerpts
- Minimum score of 100 points for a correct answer
- High-score storage in the browser
- End-of-game results overview showing:
  - correct and incorrect answers
  - submitted answer
  - identified song and artist
  - total number of correctly guessed songs
  - playback button for each identified song
  - shared volume control for result playback
- Responsive interface for desktop and mobile devices
- Error messages for unavailable players, invalid sign-ins, or unreadable playlists

## Game Flow

1. Connect to Spotify.
2. Select one or more playlists or saved favorite songs.
3. Choose the excerpt length, number of rounds, and game mode.
4. Identify a song based on its excerpt.
5. Submit an answer or skip the song.
6. After the answer is revealed, listen to the complete song from the beginning.
7. At the end, view the score and detailed answer overview.

The excerpt is selected randomly for each round. Its start position is approximately between 15% and 70% of the song length, while taking the configured excerpt length into account.

## Scoring

The base score is a maximum of 1,000 points and decreases based on the time needed to answer. The excerpt-length multiplier is then applied:

| Excerpt length | Multiplier |
| --- | ---: |
| 5 seconds | 1.5 |
| 10 seconds | 1.2 |
| 20 seconds | 1.0 |

A correct answer always awards at least **100 points**. Incorrect and skipped answers award no points.

## Requirements

- A Spotify account with **Spotify Premium**
- A modern web browser
- A local HTTP or HTTPS environment
- A registered Spotify app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)

The Spotify Web Playback SDK requires a Premium account. The page must not be opened directly using `file://`.

## Local Setup

1. Create an app in the Spotify Developer Dashboard or use an existing app.
2. Add the redirect URI of the local environment to the Spotify app, for example:

   ```text
   http://127.0.0.1:8000/index.html
   ```

3. Set the Spotify app's `CLIENT_ID` in `app.js`.
4. Start the project with a local web server, for example:

   ```bash
   python -m http.server 8000
   ```

5. Open `http://127.0.0.1:8000/index.html` in a browser.

The client ID is not a password or secret. A Spotify client secret must not be placed in this frontend and is not required for the PKCE sign-in flow.

## Project Files

| File | Description |
| --- | --- |
| `index.html` | Structure of the login, selection, game, and results views |
| `app.js` | Spotify authentication, playlist loading, playback, game, and scoring logic |
| `styles.css` | Design and responsive layout for desktop and mobile devices |

## Spotify Features Used

The project uses the Spotify Web API to load user information, playlists, and saved favorite songs. Playback is provided through the [Spotify Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk).

The following permissions are requested for authentication and playback, among others:

- `streaming`
- `playlist-read-private`
- `playlist-read-collaborative`
- `user-library-read`
- `user-modify-playback-state`
- `user-read-playback-state`

Usage is subject to the [Spotify Developer Terms](https://developer.spotify.com/terms) and Spotify platform policies.
