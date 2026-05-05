import React, { useState, useCallback } from 'react';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: string;
  className?: string;
}

const Avatar: React.FC<AvatarProps> = ({ 
  src, 
  name = 'U', 
  size = 'size-12', 
  className = '' 
}) => {
  const [imageError, setImageError] = useState(false);

  // Reset error state whenever avatar source changes — derived from props.
  if (src && imageError) {
    setImageError(false);
  }

  const getInitial = useCallback(() => {
    if (!name) return 'U';
    const trimmed = name.trim();
    if (!trimmed) return 'U';
    
    // First letter of first word, uppercase
    return trimmed[0].toUpperCase();
  }, [name]);

  const handleImageError = useCallback(() => {
    setImageError(true);
  }, []);

  const avatarClasses = `relative ${size} rounded-full overflow-hidden ring-1 ring-border/50 shadow-md ${className}`;

  if (src && !imageError) {
    return (
      <div className={avatarClasses}>
        <img
          key={src || "avatar"}
          src={src}
          alt="Avatar"
          className="w-full h-full object-cover"
          onError={handleImageError}
        />
      </div>
    );
  }

  return (
    <div 
      className={`${avatarClasses} bg-gradient-to-br from-primary to-primary-foreground/30 flex items-center justify-center`}
      title={name || 'User'}
    >
      <span className="text-lg font-bold text-primary-foreground drop-shadow-sm leading-none">
        {getInitial()}
      </span>
    </div>
  );
};

export default Avatar;

