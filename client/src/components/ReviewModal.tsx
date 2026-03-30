import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Star,
  Loader2,
  ImagePlus,
  Trash2,
  Camera,
  RefreshCw,
} from "lucide-react";
import { apiService } from "../services/api";
import type { OrderItemResponse } from "../services/api";
import { useToast } from "../context/ToastContext";

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderItem: OrderItemResponse;
  onSuccess: () => void;
}

const ReviewModal: React.FC<ReviewModalProps> = ({
  isOpen,
  onClose,
  orderItem,
  onSuccess,
}) => {
  const [rating, setRating] = useState(0);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [reviewImageFile, setReviewImageFile] = useState<File | null>(null);
  const [reviewImagePreview, setReviewImagePreview] = useState("");
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraFacingMode, setCameraFacingMode] = useState<
    "user" | "environment"
  >("environment");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const stopCameraStream = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const closeCamera = () => {
    stopCameraStream();
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraOpen(false);
    setIsStartingCamera(false);
    setCameraError("");
  };

  const startCamera = async (
    preferredFacingMode: "user" | "environment" = cameraFacingMode,
  ) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      addToast("Camera is not supported on this browser. Using file upload instead.", "error");
      fileInputRef.current?.click();
      return;
    }

    setIsStartingCamera(true);
    setCameraError("");

    try {
      stopCameraStream();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: preferredFacingMode },
        },
        audio: false,
      });

      mediaStreamRef.current = stream;
      setCameraFacingMode(preferredFacingMode);
      setIsCameraOpen(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {
            // Ignore play race errors on some browsers.
          });
        }
      });
    } catch (error) {
      console.error("Failed to start camera:", error);
      setCameraError("Unable to access camera. Please allow permission or use Upload.");
      addToast("Unable to access camera. Please allow camera permission.", "error");
      setIsCameraOpen(false);
    } finally {
      setIsStartingCamera(false);
    }
  };

  const switchCamera = async () => {
    const nextFacing = cameraFacingMode === "environment" ? "user" : "environment";
    await startCamera(nextFacing);
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas) {
      addToast("Camera is not ready yet.", "error");
      return;
    }

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;

    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      addToast("Failed to capture image.", "error");
      return;
    }

    context.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          addToast("Failed to capture image.", "error");
          return;
        }

        const file = new File([blob], `review-camera-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });

        if (file.size > 5 * 1024 * 1024) {
          addToast("Captured image is too large. Please try again.", "error");
          return;
        }

        if (reviewImagePreview.startsWith("blob:")) {
          URL.revokeObjectURL(reviewImagePreview);
        }

        setReviewImageFile(file);
        setReviewImagePreview(URL.createObjectURL(file));
        closeCamera();
      },
      "image/jpeg",
      0.9,
    );
  };

  const clearSelectedImage = () => {
    if (reviewImagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(reviewImagePreview);
    }
    setReviewImagePreview("");
    setReviewImageFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resetForm = () => {
    setRating(0);
    setHoveredRating(0);
    setTitle("");
    setComment("");
    closeCamera();
    clearSelectedImage();
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      if (reviewImagePreview.startsWith("blob:")) {
        URL.revokeObjectURL(reviewImagePreview);
      }
    };
  }, [reviewImagePreview]);

  useEffect(() => {
    if (!isOpen) {
      closeCamera();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (rating === 0) {
      addToast("Please select a rating", "error");
      return;
    }

    if (!comment.trim()) {
      addToast("Please write a review comment", "error");
      return;
    }

    setIsSubmitting(true);

    try {
      let uploadedImageUrl: string | undefined;

      if (reviewImageFile) {
        const uploadResponse = await apiService.reviews.uploadImage(reviewImageFile);
        uploadedImageUrl = uploadResponse.image_url;
      }

      await apiService.reviews.create({
        order_item_id: orderItem.id,
        rating,
        comment: comment.trim(),
        title: title.trim() || undefined,
        image_url: uploadedImageUrl,
      });

      addToast("Review submitted successfully!", "success");

      resetForm();
      
      onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error("Failed to submit review:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Failed to submit review";
      addToast(errorMessage, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!isSubmitting) {
      resetForm();
      onClose();
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      addToast("Please select an image file.", "error");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      addToast("Image must be 5MB or smaller.", "error");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    if (reviewImagePreview.startsWith("blob:")) {
      URL.revokeObjectURL(reviewImagePreview);
    }

    const previewUrl = URL.createObjectURL(file);
    setReviewImageFile(file);
    setReviewImagePreview(previewUrl);
  };

  return (
    <>
      <div className="fixed inset-0 !m-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
        <div className="bg-card rounded-2xl border border-border shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              Write a Review
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Share your experience with this product
            </p>
          </div>
          <button
            onClick={handleClose}
            disabled={isSubmitting}
            className="size-8 rounded-lg hover:bg-muted transition-colors flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
          {/* Product Info */}
          <div className="flex gap-4 mb-6 p-4 bg-muted/30 rounded-lg">
            <div className="w-16 h-16 bg-muted rounded-lg overflow-hidden flex-shrink-0">
              {orderItem.product_image ? (
                <img
                  src={orderItem.product_image}
                  alt={orderItem.product_name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <span className="text-2xl">📦</span>
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-medium text-foreground text-sm">
                {orderItem.product_name}
              </h4>
              {orderItem.variant_info && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {orderItem.variant_info}
                </p>
              )}
            </div>
          </div>

          {/* Rating */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-foreground mb-3">
              Rating <span className="text-red-500">*</span>
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoveredRating(star)}
                  onMouseLeave={() => setHoveredRating(0)}
                  className="transition-transform hover:scale-110 focus:outline-none"
                >
                  <Star
                    className={`w-8 h-8 transition-colors ${
                      star <= (hoveredRating || rating)
                        ? "fill-yellow-400 text-yellow-400"
                        : "text-gray-300 dark:text-gray-600"
                    }`}
                  />
                </button>
              ))}
              {rating > 0 && (
                <span className="ml-2 text-sm text-muted-foreground">
                  {rating} {rating === 1 ? "star" : "stars"}
                </span>
              )}
            </div>
          </div>

          {/* Title (Optional) */}
          <div className="mb-6">
            <label
              htmlFor="review-title"
              className="block text-sm font-medium text-foreground mb-2"
            >
              Review Title (Optional)
            </label>
            <input
              id="review-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Great product!"
              maxLength={200}
              disabled={isSubmitting}
              className="w-full px-4 py-2 rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
            />
          </div>

          {/* Comment */}
          <div className="mb-6">
            <label
              htmlFor="review-comment"
              className="block text-sm font-medium text-foreground mb-2"
            >
              Your Review <span className="text-red-500">*</span>
            </label>
            <textarea
              id="review-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Tell us what you think about this product..."
              rows={6}
              required
              disabled={isSubmitting}
              className="w-full px-4 py-3 rounded-lg border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50 resize-none"
            />
            <p className="text-xs text-muted-foreground mt-1">
              {comment.length} characters
            </p>
          </div>

          {/* Optional Photo */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-foreground mb-2">
              Add Photo (Optional)
            </label>

            <input
              ref={fileInputRef}
              id="review-image-upload"
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
              disabled={isSubmitting}
              className="hidden"
            />
            {!reviewImagePreview ? (
              <div className="rounded-lg border border-dashed border-border p-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    <ImagePlus className="w-4 h-4" />
                    Upload Product Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => startCamera("environment")}
                    disabled={isSubmitting || isStartingCamera}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    {isStartingCamera ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    Open Camera
                  </button>
                </div>
                {cameraError && (
                  <p className="text-xs text-red-500 mt-2">{cameraError}</p>
                )}
                <p className="text-xs text-muted-foreground mt-2">
                  JPG, PNG, WEBP up to 5MB.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-border p-3">
                <img
                  src={reviewImagePreview}
                  alt="Selected review"
                  className="w-full max-h-56 object-cover rounded-md"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    Change Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => startCamera(cameraFacingMode)}
                    disabled={isSubmitting || isStartingCamera}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted transition-colors disabled:opacity-50"
                  >
                    {isStartingCamera ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5" />
                    )}
                    Retake with Camera
                  </button>
                  <button
                    type="button"
                    onClick={clearSelectedImage}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-medium hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1 py-3 px-4 rounded-lg border border-border text-foreground font-medium hover:bg-muted transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || rating === 0 || !comment.trim()}
              className="flex-1 py-3 px-4 rounded-lg bg-primary text-primary-foreground font-medium hover:brightness-95 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Submit Review"
              )}
            </button>
          </div>
        </form>
      </div>
      </div>

      {isCameraOpen && (
        <div className="fixed inset-0 !m-0 z-[120] bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
          <div className="w-full max-w-3xl rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border">
              <h3 className="text-sm font-semibold text-foreground">Take Photo</h3>
              <button
                type="button"
                onClick={closeCamera}
                className="inline-flex items-center justify-center rounded-md p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="w-full aspect-video rounded-xl overflow-hidden bg-black relative">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
              </div>

              <canvas ref={canvasRef} className="hidden" />

              {cameraError && (
                <p className="text-sm text-red-500">{cameraError}</p>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={closeCamera}
                  className="px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={switchCamera}
                  disabled={isStartingCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isStartingCamera ? "animate-spin" : ""}`} />
                  Switch Camera
                </button>
                <button
                  type="button"
                  onClick={captureFromCamera}
                  disabled={isStartingCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:brightness-95 transition-all disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  Capture Photo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ReviewModal;
