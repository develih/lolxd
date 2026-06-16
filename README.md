# Discord Imgur-style GIF Bot

Bot de Discord para VPS que recibe videos o GIFs, los convierte a GIF optimizado con FFmpeg y responde solo el link final.

## Requisitos

- Node.js 18+
- FFmpeg instalado y disponible como `ffmpeg`
- Bot de Discord con `Message Content Intent` habilitado
- Nginx/Apache sirviendo `/var/www/html/files` desde `https://harmful.services/files`

## Instalacion

```bash
npm install
cp .env.example .env
nano .env
npm start
```

Variables principales:

```env
DISCORD_TOKEN=put_your_discord_bot_token_here
PUBLIC_BASE_URL=https://harmful.services/files
OUTPUT_DIR=/var/www/html/files
WORK_DIR=./work
FFMPEG_PATH=ffmpeg
MAX_ATTACHMENT_MB=50
```

## Comportamiento

Por cada adjunto compatible, el bot genera un ID con timestamp, palabras random en ingles y sufijo aleatorio:

```text
input_<id>.mp4
palette_<id>.png
output_<id>.gif
```

Luego mueve el GIF final a:

```text
/var/www/html/files/output_<id>.gif
```

Y responde en Discord solamente:

```text
https://harmful.services/files/output_<id>.gif
```
