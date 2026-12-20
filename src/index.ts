import fs from 'node:fs';
import path from 'node:path';
import { Bot, Context, InlineKeyboard, session, SessionFlavor } from 'grammy';
import { config } from './config';
import { channels } from './db';
import { encrypt } from './security';
import { parsePlaylist } from './playlist';
import { startBroadcast, stopBroadcast } from './worker';

type Wizard = {
  step?: 'name'|'destination'|'publish_url'|'stream_key'|'logo'|'playlist'|'mode';
  name?: string; destination?: 'youtube'|'rtmp'; publishUrl?: string; streamKey?: string;
  logoPath?: string|null; playlist?: string[]; mode?: 'random'|'sequential';
};
type SessionData = { wizard?: Wizard };
type BotContext = Context & SessionFlavor<SessionData>;
const bot = new Bot<BotContext>(config.BOT_TOKEN);
bot.use(session({ initial: (): SessionData => ({}) }));

function owner(ctx: BotContext): boolean {
  return ctx.from?.id === config.OWNER_TELEGRAM_ID && ctx.chat?.type === 'private';
}
function menu() {
  return new InlineKeyboard()
    .text('➕ Add channel','add').text('📺 My channels','channels').row()
    .text('ℹ️ Help','help');
}
function channelMenu(id:number) {
  return new InlineKeyboard().text('▶️ Start','start:'+id).text('⏹ Stop','stop:'+id).row()
    .text('🔄 Restart','restart:'+id).text('🗑 Delete','delete:'+id);
}
async function showChannels(ctx:BotContext) {
  const list=channels.all();
  if (!list.length) return ctx.reply('No channels yet. Tap Add channel to create your first one.',{reply_markup:menu()});
  for (const c of list) {
    await ctx.reply(`📺 ${c.name} (ID: ${c.id})\nDestination: ${c.destination.toUpperCase()}\nVideos: ${JSON.parse(c.playlist_json).length}\nMode: ${c.playback_mode}\nStatus: ${c.status}`,{reply_markup:channelMenu(c.id)});
  }
}
function begin(ctx:BotContext) {
  ctx.session.wizard={step:'name'};
  return ctx.reply('Let’s add a channel. First, send a name for it.');
}
bot.use(async (ctx,next) => {
  if (!owner(ctx)) {
    if (ctx.chat) await ctx.reply('🔒 Private owner access only.');
    return;
  }
  await next();
});
bot.command('start',ctx=>ctx.reply('🎬 ReelRelay Bot 1\nYour private live-stream control panel.',{reply_markup:menu()}));
bot.command('help',ctx=>ctx.reply('/addchannel — create a channel\n/channels — list channels\n/status ID — inspect a channel\n/startstream ID — start (worker pending)\n/stopstream ID — stop\n\nOnly your private Telegram account is authorized.'));
bot.command('addchannel',begin);
bot.command('channels',showChannels);
bot.command('status',async ctx=>{
  const id=Number(ctx.match);
  const c=channels.get(id);
  if(!c) return ctx.reply('Channel not found. Use /channels.');
  await ctx.reply(`#${c.id} ${c.name}\nDestination: ${c.destination}\nPlaylist items: ${JSON.parse(c.playlist_json).length}\nPlayback: ${c.playback_mode}\nStatus: ${c.status}\nCredentials: stored encrypted (hidden)`);
});
bot.command('startstream',async ctx=>{
  try { await startBroadcast(Number(ctx.match)); }
  catch(e) { await ctx.reply((e as Error).message); }
});
bot.command('stopstream',async ctx=>{
  try { await stopBroadcast(Number(ctx.match)); await ctx.reply('Channel stopped.'); }
  catch(e) { await ctx.reply((e as Error).message); }
});
bot.callbackQuery('help',ctx=>ctx.answerCallbackQuery().then(()=>ctx.reply('/addchannel\n/channels\n/status ID\n/startstream ID\n/stopstream ID')));
bot.callbackQuery('channels',async ctx=>{await ctx.answerCallbackQuery(); await showChannels(ctx);});
bot.callbackQuery('add',async ctx=>{await ctx.answerCallbackQuery(); await begin(ctx);});
bot.callbackQuery(/^start:(\d+)$/,async ctx=>{
  const id=Number(ctx.match[1]); await ctx.answerCallbackQuery();
  try { await startBroadcast(id); } catch(e) { await ctx.reply((e as Error).message); }
});
bot.callbackQuery(/^stop:(\d+)$/,async ctx=>{
  const id=Number(ctx.match[1]); await ctx.answerCallbackQuery();
  try { await stopBroadcast(id); await ctx.reply('Channel stopped.'); } catch(e) { await ctx.reply((e as Error).message); }
});
bot.callbackQuery(/^restart:(\d+)$/,async ctx=>{
  const id=Number(ctx.match[1]); await ctx.answerCallbackQuery();
  try { await stopBroadcast(id); await startBroadcast(id); } catch(e) { await ctx.reply((e as Error).message); }
});
bot.callbackQuery(/^delete:(\d+)$/,async ctx=>{
  const id=Number(ctx.match[1]); await ctx.answerCallbackQuery();
  if(channels.delete(id)) await ctx.reply(`Channel #${id} deleted from configuration.`);
  else await ctx.reply('Channel not found.');
});

bot.on('message:text',async ctx=>{
  const w=ctx.session.wizard;
  if(!w?.step) return;
  const text=ctx.message.text.trim();
  switch(w.step) {
    case 'name':
      if(text.length<2 || text.length>50) return ctx.reply('Name must be 2–50 characters. Try again.');
      w.name=text; w.step='destination';
      return ctx.reply('Choose destination:',{reply_markup:new InlineKeyboard().text('YouTube Live','dest:youtube').text('Custom RTMP','dest:rtmp')});
    case 'publish_url':
      try { const u=new URL(text); if(!['rtmp:','rtmps:'].includes(u.protocol)) throw new Error(); }
      catch { return ctx.reply('Send a valid rtmp:// or rtmps:// publishing URL.'); }
      w.publishUrl=text; w.step='stream_key';
      return ctx.reply('Send the stream key, or send - if the publishing URL already contains everything. It will be encrypted and never echoed.');
    case 'stream_key':
      w.streamKey=text==='-'?'':text; w.step='logo';
      return ctx.reply('Upload a channel logo as a photo, or send /skiplogo.');
    case 'playlist': {
      const urls=parsePlaylist(text);
      if(!urls.length) return ctx.reply('I could not find any valid HTTP(S) links. Paste one URL per line.');
      w.playlist=[...new Set([...(w.playlist??[]),...urls])];
      w.step='mode';
      return ctx.reply(`Added ${urls.length} links (${w.playlist.length} unique total). Choose playback mode:`,{reply_markup:new InlineKeyboard().text('🔀 Random','mode:random').text('➡️ Sequential','mode:sequential')});
    }
  }
});
bot.callbackQuery(/^dest:(youtube|rtmp)$/,async ctx=>{
  await ctx.answerCallbackQuery();
  const w=ctx.session.wizard; if(!w) return;
  w.destination=ctx.match[1] as 'youtube'|'rtmp'; w.step='publish_url';
  await ctx.reply(w.destination==='youtube'?'Send YouTube RTMPS ingest URL (default: rtmps://a.rtmps.youtube.com:443/live2).':'Send the full custom RTMP publishing URL.');
});
bot.callbackQuery(/^mode:(random|sequential)$/,async ctx=>{
  await ctx.answerCallbackQuery();
  const w=ctx.session.wizard; if(!w?.name||!w.destination||!w.publishUrl) return;
  w.mode=ctx.match[1] as 'random'|'sequential';
  const id=channels.create({name:w.name,destination:w.destination,publish_url:w.publishUrl,encrypted_key:w.streamKey?encrypt(w.streamKey):null,logo_path:w.logoPath??null,playback_mode:w.mode,playlist_json:JSON.stringify(w.playlist??[])});
  ctx.session.wizard=undefined;
  await ctx.reply(`✅ Saved ${w.name} as channel #${id}.\n${(w.playlist??[]).length} video links stored.\nSecrets are encrypted. Live start remains disabled until the FFmpeg worker is completed.`,{reply_markup:menu()});
});
bot.command('skiplogo',ctx=>{
  const w=ctx.session.wizard; if(!w||w.step!=='logo') return;
  w.logoPath=null; w.step='playlist';
  return ctx.reply('Now paste your video URLs (one per line).');
});
bot.on('message:photo',async ctx=>{
  const w=ctx.session.wizard; if(!w||w.step!=='logo') return;
  const photo=ctx.message.photo.at(-1);
  if(!photo) return ctx.reply('Could not read that image. Try again.');
  const file=await ctx.api.getFile(photo.file_id);
  if(!file.file_path) return ctx.reply('Could not retrieve the logo file.');
  const destination=path.join(config.DATA_DIR,'logos'); fs.mkdirSync(destination,{recursive:true});
  const target=path.join(destination,`logo-${Date.now()}-${ctx.from.id}.jpg`);
  const response=await fetch(`https://api.telegram.org/file/bot${config.BOT_TOKEN}/${file.file_path}`);
  if(!response.ok) return ctx.reply('Logo download failed. Try again or /skiplogo.');
  fs.writeFileSync(target,Buffer.from(await response.arrayBuffer()));
  w.logoPath=target; w.step='playlist';
  await ctx.reply('Logo saved. Now paste video URLs, one per line.');
});
bot.catch(err=>{ console.error('Telegram update failed:',err.error.message); });
bot.start({onStart:()=>console.log('ReelRelay Bot 1 is running.')});
