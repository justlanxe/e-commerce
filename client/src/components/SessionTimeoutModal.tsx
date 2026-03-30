import { useEffect, useState } from "react";
import { X } from "lucide-react";

interface SessionTimeoutModalProps {
  isOpen: boolean;
  remainingTime: number;
  onStayLoggedIn: () => void;
  onLogout: () => void;
}

export default function SessionTimeoutModal({
  isOpen,
  remainingTime,
  onStayLoggedIn,
  onLogout,
}: SessionTimeoutModalProps) {
  const [timeLeft, setTimeLeft] = useState(remainingTime);

  useEffect(() => {
    if (!isOpen) return;

    // Initialize time left when modal opens
    const startTime = Date.now();
    const endTime = startTime + remainingTime;

    const interval = setInterval(() => {
      const now = Date.now();
      const remaining = Math.max(0, endTime - now);

      setTimeLeft(remaining);

      if (remaining === 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, remainingTime]);

  if (!isOpen) return null;

  const seconds = Math.ceil(timeLeft / 1000);

  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div className="flex items-center justify-between p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900">
            Session Timeout Warning
          </h2>
          <button
            onClick={onStayLoggedIn}
            className="text-gray-400 hover:text-gray-600"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6">
          <div className="mb-4">
            <p className="text-gray-700 mb-2">
              Your session is about to expire due to inactivity.
            </p>
            <p className="text-gray-600">
              You will be automatically logged out in:
            </p>
          </div>

          <div className="bg-yellow-50 border-2 border-yellow-400 rounded-lg p-4 mb-6">
            <div className="text-center">
              <div className="text-4xl font-bold text-yellow-600">
                {seconds}
              </div>
              <div className="text-sm text-yellow-700 mt-1">
                {seconds === 1 ? "second" : "seconds"}
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onStayLoggedIn}
              className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 transition-colors font-medium"
            >
              Stay Logged In
            </button>
            <button
              onClick={onLogout}
              className="flex-1 bg-gray-200 text-gray-700 py-2 px-4 rounded-md hover:bg-gray-300 transition-colors font-medium"
            >
              Logout Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
