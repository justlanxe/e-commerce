import { Mail, Phone, MapPin, Calendar, User, Edit3 } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function ProfileInfo() {
  const { user } = useAuth();

  return (
    <div className="space-y-8">
      {/* Profile Header */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <div className="flex flex-col sm:flex-row gap-6">
          {/* Avatar */}
          <div className="flex-shrink-0">
            <div className="size-24 rounded-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-2xl font-bold">
              {user?.displayName?.charAt(0) || user?.email?.charAt(0) || "U"}
            </div>
          </div>

          {/* User Info */}
          <div className="flex-1">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
              <div>
                <h2 className="text-2xl font-bold text-foreground mb-2">
                  {user?.displayName || "User Profile"}
                </h2>
                <p className="text-muted-foreground">
                  Manage your account information and preferences
                </p>
              </div>
              <button className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:brightness-95 hover:scale-105 transition-all active:scale-95">
                <Edit3 className="w-4 h-4" />
                Edit Profile
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Contact Information */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <h3 className="text-lg font-semibold text-foreground mb-6">
          Contact Information
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Email */}
          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Mail className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Email Address</p>
              <p className="font-medium text-foreground truncate">
                {user?.email || "Not provided"}
              </p>
            </div>
          </div>

          {/* Phone */}
          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Phone className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Phone Number</p>
              <p className="font-medium text-foreground truncate">
                {user?.phoneNumber || "Not provided"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Address Information */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-foreground">
            Address Information
          </h3>
          <button className="text-primary hover:underline text-sm font-medium">
            Update Address
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <MapPin className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Shipping Address</p>
              <p className="font-medium text-foreground">
                123 Main Street, New York, NY 10001
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Billing Address</p>
              <p className="font-medium text-foreground">
                Same as shipping address
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Account Details */}
      <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-8">
        <h3 className="text-lg font-semibold text-foreground mb-6">
          Account Details
        </h3>

        <div className="space-y-4">
          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <Calendar className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Member Since</p>
              <p className="font-medium text-foreground">December 2023</p>
            </div>
          </div>

          <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/50">
            <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-5 h-5 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-muted-foreground">Account Status</p>
              <span className="inline-flex items-center gap-2 font-medium text-green-600">
                <div className="w-2 h-2 rounded-full bg-green-600"></div>
                Active
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Account Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center">
          <div className="text-2xl font-bold text-primary mb-1">12</div>
          <div className="text-sm text-muted-foreground">Total Orders</div>
        </div>

        <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center">
          <div className="text-2xl font-bold text-primary mb-1">$1,249</div>
          <div className="text-sm text-muted-foreground">Total Spent</div>
        </div>

        <div className="bg-card border border-gray-200 dark:border-gray-800 rounded-2xl p-6 text-center">
          <div className="text-2xl font-bold text-primary mb-1">8</div>
          <div className="text-sm text-muted-foreground">Saved Designs</div>
        </div>
      </div>
    </div>
  );
}
