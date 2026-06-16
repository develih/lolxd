import 'dotenv/config';

import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  Client,
  GatewayIntentBits,
  Partials
} from 'discord.js';

const token = process.env.DISCORD_TOKEN;
const publicBaseUrl = (process.env.PUBLIC_BASE_URL ?? 'https://harmful.services/files').replace(/\/+$/, '');
const outputDir = process.env.OUTPUT_DIR ?? '/var/www/html/files';
const workDir = process.env.WORK_DIR ?? './work';
const ffmpegPath = process.env.FFMPEG_PATH ?? 'ffmpeg';
const maxAttachmentBytes = Number(process.env.MAX_ATTACHMENT_MB ?? 50) * 1024 * 1024;

const randomWords = [
  'amber', 'anchor', 'april', 'arrow', 'atlas', 'baker', 'beacon', 'berry',
  'birch', 'breeze', 'bright', 'brook', 'canyon', 'cedar', 'cherry', 'cloud',
  'copper', 'crystal', 'delta', 'ember', 'fabric', 'forest', 'harbor', 'hazel',
  'island', 'jacket', 'juniper', 'kernel', 'ladder', 'lantern', 'maple', 'meadow',
  'midnight', 'mirror', 'motion', 'nectar', 'novel', 'ocean', 'orange', 'orchid',
  'pepper', 'planet', 'prairie', 'quartz', 'radar', 'ribbon', 'river', 'rocket',
  'silver', 'sunset', 'thunder', 'timber', 'velvet', 'violet', 'wander', 'willow'
];

if (!token) {
  throw new Error('Missing DISCORD_TOKEN in environment.');
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

client.once('ready', () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
  if (message.author.bot || message.attachments.size === 0) {
    return;
  }

  const attachment = message.attachments.find(isSupportedAttachment);
  if (!attachment) {
    return;
  }

  try {
    const finalUrl = await convertAttachmentToGif(attachment);
    await message.reply(finalUrl);
  } catch (error) {
    console.error(error);
  }
});

async function convertAttachmentToGif(attachment) {
  await mkdir(workDir, { recursive: true });
  await mkdir(outputDir, { recursive: true });

  const id = createUniqueId();
  const inputPath = path.join(workDir, `input_${id}.mp4`);
  const palettePath = path.join(workDir, `palette_${id}.png`);
  const tempGifPath = path.join(workDir, `output_${id}.gif`);
  const finalGifName = `output_${id}.gif`;
  const finalGifPath = path.join(outputDir, finalGifName);

  try {
    await downloadAttachment(attachment, inputPath);

    await runFfmpeg([
      '-y',
      '-i', inputPath,
      '-vf', 'fps=15,scale=640:-1:flags=lanczos,palettegen',
      palettePath
    ]);

    await runFfmpeg([
      '-y',
      '-i', inputPath,
      '-i', palettePath,
      '-lavfi', 'fps=15,scale=640:-1:flags=lanczos[x];[x][1:v]paletteuse',
      tempGifPath
    ]);

    await moveFile(tempGifPath, finalGifPath);

    return `${publicBaseUrl}/${encodeURIComponent(finalGifName)}`;
  } finally {
    await Promise.allSettled([
      rm(inputPath, { force: true }),
      rm(palettePath, { force: true }),
      rm(tempGifPath, { force: true })
    ]);
  }
}

function createUniqueId() {
  const timestamp = Date.now();
  const firstWord = pickRandomWord();
  const secondWord = pickRandomWord();
  const suffix = crypto.randomBytes(3).toString('hex');

  return `${timestamp}_${firstWord}_${secondWord}_${suffix}`;
}

function pickRandomWord() {
  return randomWords[crypto.randomInt(randomWords.length)];
}

function isSupportedAttachment(attachment) {
  const contentType = attachment.contentType?.toLowerCase() ?? '';
  const fileName = attachment.name?.toLowerCase() ?? '';

  return (
    contentType.startsWith('video/') ||
    contentType === 'image/gif' ||
    fileName.endsWith('.gif') ||
    fileName.endsWith('.mp4') ||
    fileName.endsWith('.mov') ||
    fileName.endsWith('.webm') ||
    fileName.endsWith('.mkv')
  );
}

async function downloadAttachment(attachment, destinationPath) {
  if (attachment.size > maxAttachmentBytes) {
    throw new Error(`Attachment is larger than ${process.env.MAX_ATTACHMENT_MB ?? 50} MB.`);
  }

  const response = await fetch(attachment.url);
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download attachment: ${response.status} ${response.statusText}`);
  }

  const body = Readable.fromWeb(response.body);
  await pipeline(body, createWriteStream(destinationPath));
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { windowsHide: true });
    let stderr = '';

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('error', reject);

    child.on('close', (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`FFmpeg exited with code ${code}:\n${stderr}`));
    });
  });
}

async function moveFile(sourcePath, destinationPath) {
  try {
    await rename(sourcePath, destinationPath);
  } catch (error) {
    if (error.code !== 'EXDEV') {
      throw error;
    }

    await copyFile(sourcePath, destinationPath);
    await rm(sourcePath, { force: true });
  }
}

client.login(token);
