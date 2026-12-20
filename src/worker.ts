import { channels } from './db';

/**
 * Broadcast process supervisor placeholder.
 * Intentionally does not mark a channel live or spawn FFmpeg until the continuous
 * playlist pipeline, signal handling, reconnect policy and health checks are implemented.
 */
export async function startBroadcast(channelId: number): Promise<void> {
  const channel = channels.get(channelId);
  if (!channel) throw new Error('Channel not found.');
  if (channel.status === 'running') throw new Error('Channel is already marked running.');
  if (JSON.parse(channel.playlist_json).length === 0) throw new Error('Add at least one video URL first.');
  throw new Error('FFmpeg broadcast worker is not implemented yet. Configuration is saved safely; live start is disabled until the continuous streaming worker is ready.');
}
export async function stopBroadcast(channelId: number): Promise<void> {
  const channel = channels.get(channelId);
  if (!channel) throw new Error('Channel not found.');
  channels.status(channelId, 'stopped');
}
