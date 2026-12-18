import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage } from "@/lib/utils/image";
import { fetchCurrentUserId } from "@/lib/utils/incidents";

export { fetchCurrentUserId };

export type TrainingType = "field" | "hse";
export type TrainingShift = "day" | "night";

export type TrainingTopic = {
  id: string;
  name_ar: string;
  lesson_title: string | null;
  category: string | null;
  outline_text: string | null;
  lesson_content: string | null;
};

export async function fetchTrainingTopics(
  supabase: SupabaseClient,
  trainingType: TrainingType
): Promise<TrainingTopic[]> {
  const { data } = await supabase
    .from("training_topics_catalog")
    .select("id, name_ar, lesson_title, category, outline_text, lesson_content")
    .eq("training_type", trainingType)
    .eq("status", "active")
    .order("display_order", { ascending: true });
  return (data ?? []) as TrainingTopic[];
}

export type TrainingSession = {
  id: string;
  site_id: string;
  training_type: TrainingType;
  topic_id: string | null;
  custom_topic_text: string | null;
  session_date: string;
  shift: TrainingShift;
  trainer_name: string;
  attendee_count: number;
  notes: string | null;
  photos: string[];
  report_sent_at: string | null;
  created_at: string;
  topic?: { name_ar: string; lesson_title: string | null } | null;
};

export async function fetchTrainingSessions(
  supabase: SupabaseClient,
  siteId: string,
  trainingType: TrainingType,
  month?: { year: number; month: number }
): Promise<TrainingSession[]> {
  let query = supabase
    .from("training_sessions")
    .select("id, site_id, training_type, topic_id, custom_topic_text, session_date, shift, trainer_name, attendee_count, notes, photos, report_sent_at, created_at, topic:training_topics_catalog(name_ar, lesson_title)")
    .eq("site_id", siteId)
    .eq("training_type", trainingType);
  if (month) {
    const monthStart = `${month.year}-${String(month.month).padStart(2, "0")}-01`;
    const daysInMonth = new Date(month.year, month.month, 0).getDate();
    const monthEnd = `${month.year}-${String(month.month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
    query = query.gte("session_date", monthStart).lte("session_date", monthEnd);
  }
  const { data } = await query
    .order("session_date", { ascending: false })
    .order("created_at", { ascending: false });
  return ((data ?? []) as unknown as TrainingSession[]);
}

export async function addTrainingSession(
  supabase: SupabaseClient,
  payload: {
    siteId: string;
    trainingType: TrainingType;
    topicId: string | null;
    customTopicText: string | null;
    sessionDate: string;
    shift: TrainingShift;
    trainerName: string;
    attendeeCount: number;
    notes: string | null;
    photos: string[];
    operatorId: string | null;
    createdBy: string | null;
  }
): Promise<TrainingSession | null> {
  const { data } = await supabase
    .from("training_sessions")
    .insert({
      site_id: payload.siteId,
      training_type: payload.trainingType,
      topic_id: payload.topicId,
      custom_topic_text: payload.customTopicText,
      session_date: payload.sessionDate,
      shift: payload.shift,
      trainer_name: payload.trainerName,
      attendee_count: payload.attendeeCount,
      notes: payload.notes,
      photos: payload.photos,
      operator_id: payload.operatorId,
      created_by: payload.createdBy,
    })
    .select("id, site_id, training_type, topic_id, custom_topic_text, session_date, shift, trainer_name, attendee_count, notes, photos, report_sent_at, created_at, topic:training_topics_catalog(name_ar, lesson_title)")
    .single();
  return (data as unknown as TrainingSession) ?? null;
}

export async function fetchTrainingTopicById(supabase: SupabaseClient, id: string): Promise<TrainingTopic | null> {
  const { data } = await supabase
    .from("training_topics_catalog")
    .select("id, name_ar, lesson_title, category, outline_text, lesson_content")
    .eq("id", id)
    .maybeSingle();
  return (data as TrainingTopic) ?? null;
}

export async function updateTrainingSession(
  supabase: SupabaseClient,
  id: string,
  payload: {
    topicId: string | null;
    customTopicText: string | null;
    sessionDate: string;
    shift: TrainingShift;
    trainerName: string;
    attendeeCount: number;
    notes: string | null;
    photos: string[];
  }
): Promise<TrainingSession | null> {
  const { data } = await supabase
    .from("training_sessions")
    .update({
      topic_id: payload.topicId,
      custom_topic_text: payload.customTopicText,
      session_date: payload.sessionDate,
      shift: payload.shift,
      trainer_name: payload.trainerName,
      attendee_count: payload.attendeeCount,
      notes: payload.notes,
      photos: payload.photos,
    })
    .eq("id", id)
    .select("id, site_id, training_type, topic_id, custom_topic_text, session_date, shift, trainer_name, attendee_count, notes, photos, report_sent_at, created_at, topic:training_topics_catalog(name_ar, lesson_title)")
    .single();
  return (data as unknown as TrainingSession) ?? null;
}

export async function deleteTrainingSession(supabase: SupabaseClient, id: string) {
  return supabase.from("training_sessions").delete().eq("id", id);
}

export async function uploadTrainingPhoto(supabase: SupabaseClient, file: File): Promise<string | null> {
  const compressed = await compressImage(file);
  const path = `training/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  const { error } = await supabase.storage.from("daily-event-photos").upload(path, compressed);
  if (error) return null;
  const { data } = supabase.storage.from("daily-event-photos").getPublicUrl(path);
  return data.publicUrl;
}
