# X Mute Helper

A Chrome extension that syncs keywords from a local CSV file to X's (Twitter's) built-in muted words settings. Manage your muted keywords in a spreadsheet and sync them to X with one click.

Built by Claude Opus 4.5

## How It Works

```
+------------------+     +-------------------+     +------------------+
|   Local CSV      | --> |  Extension        | --> |  X Settings      |
|   (keywords)     |     |  (options page)   |     |  (muted words)   |
+------------------+     +-------------------+     +------------------+
                               |
                               v
                         +------------------+
                         |  Chrome Storage  |
                         |  - keywords      |
                         |  - synced cache  |
                         |  - sync state    |
                         +------------------+
```

### Sync Flow

1. User imports CSV via the options page
2. Keywords are parsed, normalized (lowercase, trimmed), and stored
3. User clicks "Start Sync"
4. Extension opens X's muted keywords settings page
5. Content script automates adding each keyword:
   - Fills in the keyword input
   - Clicks Save
   - Waits for X to navigate back to the list
   - Repeats for next keyword
6. Progress is tracked and synced keywords are cached to avoid duplicates

## Installation

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable "Developer mode" (toggle in top right)
4. Click "Load unpacked"
5. Select the `x-mute-helper` folder (the one containing `manifest.json`)
6. The extension icon will appear in your toolbar

## Usage

### Step 1: Prepare Your CSV File

Create a CSV file with one keyword per line. The extension reads the first column only.

Example `keywords.csv`:
```
porn
gambling
crypto scam
nft
onlyfans
```

Or with a header row (it will be treated as a keyword, so avoid generic headers):
```
keyword
spam
advertisement
clickbait
```

### Step 2: Import Keywords

1. Click the extension icon and select "Open Settings" (or right-click the icon and choose "Options")
2. Click "Choose File" and select your CSV
3. Click "Import"
4. You will see your keywords split into "Pending" and "Synced" columns

### Step 3: Sync to X

1. Make sure you are logged in to X (twitter.com/x.com)
2. Click "Start Sync"
3. A new tab will open with X's muted words settings
4. The extension will automatically add each keyword
5. Do not close or navigate away from the tab while syncing
6. Progress is shown in the options page

### Step 4: Updating Keywords

When you update your CSV and re-import:
- Keywords that were already synced will remain marked as synced
- New keywords will be added to the pending list
- To re-sync everything, check "Clear synced cache on import" before importing

### Stopping and Resuming

- Click "Stop" at any time to pause the sync
- Click "Start Sync" again to resume from where you left off
- The extension remembers which keywords have been synced

## CSV Format

- Plain text file with `.csv` or `.txt` extension
- One keyword per line (first column only)
- Supports quoted values for keywords containing commas
- Empty lines are ignored
- Keywords are normalized to lowercase and trimmed

### Example CSV Files

Simple list:
```
politics
drama
spoilers
```

With commas in keywords:
```
"buy now, limited time"
"click here, free"
spam
```

## Troubleshooting

**Extension says "No keywords imported"**
- Make sure you clicked "Import" after selecting the file

**Sync stops with an error**
- Check if you are logged in to X
- Disable other extensions that might interfere with X
- Refresh the X settings page and try again

**Keyword was skipped**
- It may already be in your synced cache
- Click "Reset Synced Cache" to mark all keywords as pending

**X shows "Something went wrong"**
- Some privacy extensions block X. Try disabling them temporarily
- Refresh the page and resume the sync

## File Structure

```
x-mute-helper/
  manifest.json       - Extension configuration
  background.js       - Service worker for state management
  options.html        - Settings page UI
  options.js          - Settings page logic
  popup.html          - Toolbar popup UI
  popup.js            - Toolbar popup logic
  content/
    xMuteSync.js      - Content script for automating X UI
  sample-keywords.csv - Example CSV file
```

## Limitations

- Only works with X's web interface (not mobile apps)
- X may rate limit if you sync too many keywords too quickly
- UI selectors may break if X updates their interface

## License

MIT

