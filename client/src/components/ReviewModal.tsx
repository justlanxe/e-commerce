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

interface SelectedReviewImage {
  file: File;
  preview: string;
}

const MAX_REVIEW_IMAGES = 5;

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
  const [reviewImages, setReviewImages] = useState<SelectedReviewImage[]>([]);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isStartingCamera, setIsStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [cameraFacingMode, setCameraFacingMode] = useState<
    "user" | "environment"
  >("environment");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const reviewImagesRef = useRef<SelectedReviewImage[]>([]);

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
      // HTTP context (local IP) — fall back to native camera capture input
      if (nativeCameraInputRef.current) {
        nativeCameraInputRef.current.setAttribute(
          "capture",
          preferredFacingMode === "user" ? "user" : "environment",
        );
        nativeCameraInputRef.current.click();
      }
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

    if (cameraFacingMode === "user") {
      context.translate(width, 0);
      context.scale(-1, 1);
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

        setReviewImages((prev) => {
          if (prev.length >= MAX_REVIEW_IMAGES) {
            addToast(`You can add up to ${MAX_REVIEW_IMAGES} photos only.`, "error");
            return prev;
          }
          return [...prev, { file, preview: URL.createObjectURL(file) }];
        });
        closeCamera();
      },
      "image/jpeg",
      0.9,
    );
  };

  const clearSelectedImages = () => {
    reviewImages.forEach((image) => {
      if (image.preview.startsWith("blob:")) {
        URL.revokeObjectURL(image.preview);
      }
    });
    setReviewImages([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeSelectedImage = (index: number) => {
    setReviewImages((prev) => {
      const image = prev[index];
      if (image?.preview.startsWith("blob:")) {
        URL.revokeObjectURL(image.preview);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const resetForm = () => {
    setRating(0);
    setHoveredRating(0);
    setTitle("");
    setComment("");
    closeCamera();
    clearSelectedImages();
  };

  useEffect(() => {
    reviewImagesRef.current = reviewImages;
  }, [reviewImages]);

  useEffect(() => {
    return () => {
      stopCameraStream();
      reviewImagesRef.current.forEach((image) => {
        if (image.preview.startsWith("blob:")) {
          URL.revokeObjectURL(image.preview);
        }
      });
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      closeCamera();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- closeCamera is a stable function; only re-run when isOpen changes
  }, [isOpen]);

  if (!isOpen) return null;

  const getApiErrorMessage = (error: unknown) => {
    const fallback = "Failed to submit review";

    if (typeof error !== "object" || error === null) {
      return fallback;
    }

    const maybeError = error as {
      response?: {
        data?: {
          error?: string;
          detail?: string;
          order_item_id?: string[];
          non_field_errors?: string[];
        };
      };
      message?: string;
    };

    const responseData = maybeError.response?.data;
    if (responseData?.error) return responseData.error;
    if (responseData?.detail) return responseData.detail;
    if (responseData?.order_item_id?.[0]) return responseData.order_item_id[0];
    if (responseData?.non_field_errors?.[0]) return responseData.non_field_errors[0];
    if (maybeError.message) return maybeError.message;

    return fallback;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (orderItem.product_id === null) {
      addToast(
        "This product is no longer available and cannot be reviewed.",
        "error",
      );
      return;
    }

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
      const uploadedImageUrls = await Promise.all(
        reviewImages.map(async (image) => {
          const uploadResponse = await apiService.reviews.uploadImage(image.file);
          return uploadResponse.image_url;
        }),
      );

      await apiService.reviews.create({
        order_item_id: orderItem.id,
        rating,
        comment: comment.trim(),
        title: title.trim() || undefined,
        image_url: uploadedImageUrls[0],
        image_urls: uploadedImageUrls,
      });

      addToast("Review submitted successfully!", "success");

      resetForm();
      
      onSuccess();
      onClose();
    } catch (error: unknown) {
      console.error("Failed to submit review:", error);
      const errorMessage = getApiErrorMessage(error);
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
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setReviewImages((prev) => {
      const remainingSlots = MAX_REVIEW_IMAGES - prev.length;
      if (remainingSlots <= 0) {
        addToast(`You can add up to ${MAX_REVIEW_IMAGES} photos only.`, "error");
        return prev;
      }

      const validSelections: SelectedReviewImage[] = [];

      files.slice(0, remainingSlots).forEach((file) => {
        if (!file.type.startsWith("image/")) {
          return;
        }
        if (file.size > 5 * 1024 * 1024) {
          return;
        }
        validSelections.push({ file, preview: URL.createObjectURL(file) });
      });

      if (validSelections.length === 0) {
        addToast("Please select image files up to 5MB each.", "error");
        return prev;
      }

      if (files.length > remainingSlots) {
        addToast(`Only ${remainingSlots} more photo(s) can be added.`, "info");
      }

      return [...prev, ...validSelections];
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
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
              multiple
              onChange={handleImageSelect}
              disabled={isSubmitting}
              className="hidden"
            />
            {/* Native camera fallback for HTTP/insecure contexts */}
            <input
              ref={nativeCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleImageSelect}
              className="hidden"
            />
            <div className="rounded-lg border border-dashed border-border p-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isSubmitting || reviewImages.length >= MAX_REVIEW_IMAGES}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50"
                >
                  <ImagePlus className="w-4 h-4" />
                  Upload Product Photo
                </button>
                <button
                  type="button"
                  onClick={() => startCamera(cameraFacingMode)}
                  disabled={
                    isSubmitting ||
                    isStartingCamera ||
                    reviewImages.length >= MAX_REVIEW_IMAGES
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50"
                >
                  {isStartingCamera ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                  Open Camera
                </button>
                {reviewImages.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSelectedImages}
                    disabled={isSubmitting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-red-200 text-red-600 text-sm font-medium hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Remove All
                  </button>
                )}
              </div>

              {cameraError && (
                <p className="text-xs text-red-500 mt-2">{cameraError}</p>
              )}

              <p className="text-xs text-muted-foreground mt-2">
                JPG, PNG, WEBP up to 5MB each. Up to {MAX_REVIEW_IMAGES} photos.
              </p>

              {reviewImages.length > 0 && (
                <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {reviewImages.map((image, index) => (
                    <div key={`${image.preview}-${index}`} className="relative rounded-lg overflow-hidden border border-border">
                      <img
                        src={image.preview}
                        alt={`Review ${index + 1}`}
                        className="h-24 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeSelectedImage(index)}
                        disabled={isSubmitting}
                        className="absolute top-1 right-1 inline-flex items-center justify-center rounded-full bg-black/60 p-1 text-white hover:bg-black/80 transition-colors disabled:opacity-50"
                        aria-label={`Remove photo ${index + 1}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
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
                  style={{ transform: cameraFacingMode === "user" ? "scaleX(-1)" : "none" }}
                />
                {/* Flip camera overlay button */}
                <button
                  type="button"
                  onClick={switchCamera}
                  disabled={isStartingCamera}
                  style={{ zIndex: 10 }}
                  className="absolute top-3 right-3 size-10 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/70 transition-all disabled:opacity-50 active:scale-95"
                  aria-label="Flip camera"
                >
                  <RefreshCw className={`w-5 h-5 ${isStartingCamera ? "animate-spin" : ""}`} />
                </button>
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
