import { z } from "zod";

export const MEDIA_TYPES = ["youtube", "video", "mixed"] as const;
export type MediaType = (typeof MEDIA_TYPES)[number];

export const DisplayPanelSchema = z.object({
  id: z.number(),
  name: z.string(),
  is_active: z.number().optional(),
  unit_id: z.number().nullable().optional(),
  media_type: z.string(),
  media_url: z.string().nullable().optional(),
  video_playlist: z.array(z.string()).optional(),
  youtube_loop: z.boolean().optional(),
  play_media_audio: z.boolean().optional(),
  service_ids: z.array(z.number()).optional(),
  room_ids: z.array(z.number()).optional(),
  services: z.array(z.object({ id: z.number(), name: z.string() })).optional(),
  rooms: z.array(z.object({ id: z.number(), name: z.string() })).optional(),
});
export type DisplayPanel = z.infer<typeof DisplayPanelSchema>;

export const VideoItemSchema = z.object({ url: z.string(), name: z.string() });
export type VideoItem = z.infer<typeof VideoItemSchema>;

/** Corpo gravado pelo cadastro (POST/PUT /api/admin/display-panels). */
export interface DisplayPanelPayload {
  name: string;
  unit_id: number | null;
  service_ids: number[];
  room_ids: number[];
  media_type: MediaType;
  media_url: string;
  video_playlist: string[];
  youtube_loop: boolean;
  play_media_audio: boolean;
}
