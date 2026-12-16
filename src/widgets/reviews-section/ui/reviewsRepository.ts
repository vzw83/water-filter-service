import { getSupabaseClient } from "@/src/shared/lib/supabase/client";
import { deleteLocalReview, getLocalReviews, saveLocalReview, updateLocalReview } from "./localReviews";

export type ReviewStatus = "pending" | "approved";
export type ReviewStorageMode = "local" | "cloud";

export type Review = {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  createdAt: string;
  status: ReviewStatus;
  photoUrl: string | null;
  photoPath: string | null;
  videoUrl: string | null;
  videoPath: string | null;
  storage: ReviewStorageMode;
  localPhoto?: Blob | null;
  localVideo?: Blob | null;
};

type ReviewRow = {
  id: string;
  author_name: string;
  rating: number;
  comment: string;
  created_at: string;
  status: ReviewStatus;
  photo_path: string | null;
  video_path: string | null;
};

function clientOrThrow() {
  const client = getSupabaseClient();
  if (!client) throw new Error("Supabase is not configured");
  return client;
}

export function getReviewStorageMode(): ReviewStorageMode {
  return getSupabaseClient() ? "cloud" : "local";
}

export async function getReviews(isAdmin: boolean) {
  const client = getSupabaseClient();
  if (!client) {
    const local = await getLocalReviews();
    return local
      .filter((review) => isAdmin || review.status === "approved")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((review): Review => ({
        ...review,
        photoPath: null,
        photoUrl: review.photo ? URL.createObjectURL(review.photo) : null,
        videoPath: null,
        videoUrl: review.video ? URL.createObjectURL(review.video) : null,
        storage: "local",
        localPhoto: review.photo,
        localVideo: review.video ?? null,
      }));
  }

  let request = client.from("reviews").select("*").order("created_at", { ascending: false });
  if (!isAdmin) request = request.eq("status", "approved");

  const { data, error } = await request;
  if (error) throw error;

  return ((data ?? []) as ReviewRow[]).map((row): Review => ({
    id: row.id,
    authorName: row.author_name,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
    status: row.status,
    photoPath: row.photo_path,
    photoUrl: row.photo_path
      ? client.storage.from("review-photos").getPublicUrl(row.photo_path).data.publicUrl
      : null,
    videoPath: row.video_path,
    videoUrl: row.video_path
      ? client.storage.from("review-videos").getPublicUrl(row.video_path).data.publicUrl
      : null,
    storage: "cloud",
  }));
}

export async function saveReview(input: {
  authorName: string;
  rating: number;
  comment: string;
  media: File | null;
}) {
  const isImage = input.media?.type.startsWith("image/") ?? false;
  const allowedTypes = isImage
    ? ["image/jpeg", "image/png", "image/webp"]
    : ["video/mp4", "video/webm"];
  const maxBytes = isImage ? 5 * 1024 * 1024 : 20 * 1024 * 1024;
  if (input.media && (!allowedTypes.includes(input.media.type) || input.media.size > maxBytes)) {
    throw new Error("Фото: JPEG, PNG или WebP до 5 МБ; видео: MP4 или WebM до 20 МБ.");
  }

  const client = getSupabaseClient();
  if (!client) {
    const isPhoto = input.media?.type.startsWith("image/") ?? false;
    await saveLocalReview({
      authorName: input.authorName,
      rating: input.rating,
      comment: input.comment,
      photo: isPhoto ? input.media : null,
      video: input.media && !isPhoto ? input.media : null,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: "pending",
    });
    return "local";
  }

  let photoPath: string | null = null;
  let videoPath: string | null = null;

  if (input.media) {
    const isPhoto = input.media.type.startsWith("image/");
    const extension = input.media.type === "image/png" ? "png"
      : input.media.type === "image/webp" ? "webp"
        : input.media.type === "video/webm" ? "webm"
          : isPhoto ? "jpg" : "mp4";
    const path = `${crypto.randomUUID()}.${extension}`;
    const bucket = isPhoto ? "review-photos" : "review-videos";
    const { error } = await client.storage.from(bucket).upload(path, input.media, {
      contentType: input.media.type,
      upsert: false,
    });
    if (error) throw error;
    if (isPhoto) photoPath = path;
    else videoPath = path;
  }

  const { error } = await client.from("reviews").insert({
    author_name: input.authorName,
    rating: input.rating,
    comment: input.comment,
    photo_path: photoPath,
    video_path: videoPath,
    status: "pending",
  });

  if (error) {
    if (photoPath) await client.storage.from("review-photos").remove([photoPath]);
    if (videoPath) await client.storage.from("review-videos").remove([videoPath]);
    throw error;
  }
  return "cloud";
}

export async function setReviewStatus(review: Review, status: ReviewStatus) {
  if (review.storage === "local") {
    await updateLocalReview({
      id: review.id,
      authorName: review.authorName,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      status,
      photo: review.localPhoto ?? null,
      video: review.localVideo ?? null,
    });
    return;
  }
  const { error } = await clientOrThrow().from("reviews").update({ status }).eq("id", review.id);
  if (error) throw error;
}

export async function deleteReview(review: Review) {
  if (review.storage === "local") {
    await deleteLocalReview(review.id);
    return;
  }
  const client = clientOrThrow();
  const { error } = await client.from("reviews").delete().eq("id", review.id);
  if (error) throw error;
  if (review.photoPath) {
    const { error: storageError } = await client.storage.from("review-photos").remove([review.photoPath]);
    if (storageError) throw storageError;
  }
  if (review.videoPath) {
    const { error: storageError } = await client.storage.from("review-videos").remove([review.videoPath]);
    if (storageError) throw storageError;
  }
}
