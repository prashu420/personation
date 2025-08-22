import React, { useState, useEffect, useRef } from 'react';
import { Bell, CheckCircle, Clock, AlertCircle, X, CheckCheck } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';

// Helper function to extract clean filename by removing timestamp prefix
const getCleanFileName = (storedFileName: string): string => {
  // Remove timestamp prefix (format: 1234567890123-filename.ext)
  const match = storedFileName.match(/^\d+-(.+)$/);
  return match ? match[1] : storedFileName;
};

interface Notification {
  notification_id: number;
  user_id: number;
  presentation_id: number;
  message: string;
  notification_type: string;
  is_read: boolean;
  created_at: string;
  presentation_title?: string;
  source_file_name?: string;
  delivered_file_name?: string;
  status?: string;
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Fetch notifications on component mount
  useEffect(() => {
    console.log('NotificationBell: Component mounted, fetching notifications');
    fetchNotifications();
    
    // Setup interval to check for new notifications more frequently (every 15 seconds for testing)
    const interval = setInterval(() => {
      console.log('NotificationBell: Interval triggered, fetching notifications');
      fetchNotifications();
    }, 15000); // Reduced from 60000 to 15000 for testing
    
    // Cleanup on unmount
    return () => clearInterval(interval);
  }, []);

  // Handle clicks outside the dropdown to close it
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Fetch notifications from API
  const fetchNotifications = async () => {
    try {
      setLoading(true);
      console.log('Fetching notifications...');
      const response = await fetch('/api/notifications');
      
      if (!response.ok) {
        console.error('API response not OK:', response.status, response.statusText);
        throw new Error('Failed to fetch notifications');
      }
      
      const data = await response.json();
      console.log('Notifications received:', data);
      
      // Make sure data is an array
      const notificationsArray = Array.isArray(data) ? data : [];
      
      setNotifications(notificationsArray);
      
      // Count unread notifications
      const unread = notificationsArray.filter((notification: Notification) => !notification.is_read);
      console.log('Unread count:', unread.length);
      setUnreadCount(unread.length);
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  // Mark all notifications as read
  const markAllAsRead = async () => {
    try {
      setLoading(true);
      
      const response = await fetch('/api/notifications/read', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})  // Empty object to mark all as read
      });
      
      if (!response.ok) {
        throw new Error('Failed to mark notifications as read');
      }
      
      // Update local state
      setNotifications(notifications.map(notification => ({
        ...notification,
        is_read: true
      })));
      
      setUnreadCount(0);
      toast.success('All notifications marked as read');
    } catch (error) {
      console.error('Error marking notifications as read:', error);
      toast.error('Failed to mark notifications as read');
    } finally {
      setLoading(false);
    }
  };

  // Mark a specific notification as read
  const markAsRead = async (notificationId: number) => {
    try {
      setLoading(true);
      
      const response = await fetch('/api/notifications/read', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ notification_ids: [notificationId] })
      });
      
      if (!response.ok) {
        throw new Error('Failed to mark notification as read');
      }
      
      // Update local state
      setNotifications(notifications.map(notification => 
        notification.notification_id === notificationId 
          ? { ...notification, is_read: true } 
          : notification
      ));
      
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
      toast.error('Failed to mark notification as read');
    } finally {
      setLoading(false);
    }
  };

  // Format date to readable string
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    // Format based on how recent
    if (diffInSeconds < 60) {
      return 'Just now';
    } else if (diffInSeconds < 3600) {
      const minutes = Math.floor(diffInSeconds / 60);
      return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
    } else if (diffInSeconds < 86400) {
      const hours = Math.floor(diffInSeconds / 3600);
      return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
    } else if (diffInSeconds < 604800) { // 7 days
      const days = Math.floor(diffInSeconds / 86400);
      return `${days} ${days === 1 ? 'day' : 'days'} ago`;
    } else {
      return date.toLocaleDateString();
    }
  };
  
  // Get notification icon based on type
  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'delivered_file':
        return <CheckCircle className="h-5 w-5 text-green-500" />;
      case 'changes_requested':
        return <AlertCircle className="h-5 w-5 text-amber-500" />;
      case 'approved':
        return <CheckCheck className="h-5 w-5 text-green-600" />;
      default:
        return <Clock className="h-5 w-5 text-blue-500" />;
    }
  };
  
  // Toggle dropdown
  const toggleDropdown = () => {
    setIsOpen(!isOpen);
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Notification Bell with Animation */}
      <button 
        onClick={toggleDropdown}
        className="relative flex items-center justify-center p-2 text-gray-600 hover:text-gray-800 transition-all"
        aria-label="Notifications"
      >
        <motion.div
          initial={{ rotate: 0 }}
          animate={{ rotate: unreadCount > 0 ? [0, 15, -15, 0] : 0 }}
          transition={{ duration: 0.5, repeat: unreadCount > 0 ? 1 : 0 }}
        >
          <Bell className="h-6 w-6" />
        </motion.div>
        
        {/* Badge Counter with Animation */}
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span 
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute top-0 right-0 bg-red-500 text-white rounded-full min-w-5 h-5 flex items-center justify-center text-xs px-1"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>
      
      {/* Notification Panel with Animation */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="absolute right-0 mt-2 w-96 bg-white rounded-lg shadow-xl py-0 z-50 max-h-[70vh] overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="p-3 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white z-10 shadow-sm">
              <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                <Bell className="h-4 w-4" /> Notifications
                {unreadCount > 0 && (
                  <span className="bg-blue-100 text-blue-800 text-xs font-medium px-2 py-0.5 rounded-full">
                    {unreadCount} new
                  </span>
                )}
              </h3>
              
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button 
                    onClick={markAllAsRead}
                    className="text-xs bg-transparent hover:bg-gray-100 text-gray-700 px-2 py-1 rounded-md transition-colors flex items-center gap-1"
                    disabled={loading}
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
                
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-gray-500 hover:text-gray-700 p-1 rounded-full hover:bg-gray-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            
            {/* Notification List with Scroll */}
            <div className="overflow-y-auto custom-scrollbar flex-1">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-gray-500 flex flex-col items-center justify-center space-y-2">
                  <Bell className="h-10 w-10 text-gray-300" />
                  <p>No notifications yet</p>
                </div>
              ) : (
                <div>
                  {notifications.map((notification) => (
                    <motion.div 
                      key={notification.notification_id}
                      initial={{ opacity: 0, x: -5 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3 }}
                      className={`px-4 py-3 border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer ${
                        notification.is_read ? 'bg-white' : 'bg-blue-50'
                      }`}
                      onClick={() => !notification.is_read && markAsRead(notification.notification_id)}
                    >
                      <div className="flex gap-3">
                        {/* Notification Icon */}
                        <div className="flex-shrink-0 pt-1">
                          {getNotificationIcon(notification.notification_type)}
                        </div>
                        
                        {/* Main Content */}
                        <div className="flex-1">
                          <div className="flex justify-between">
                            <p className={`text-sm ${notification.is_read ? 'text-gray-700' : 'text-gray-900 font-medium'}`}>
                              {notification.message}
                            </p>
                            {!notification.is_read && (
                              <div className="h-2 w-2 rounded-full bg-blue-500 ml-2 mt-1.5 flex-shrink-0"></div>
                            )}
                          </div>
                          
                          {/* File Names and Metadata */}
                          {(notification.source_file_name || notification.delivered_file_name) && (
                            <div className="mt-1">
                              {notification.source_file_name && (
                                <span className="inline-block bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded mr-2 mb-1">
                                  {getCleanFileName(notification.source_file_name || '')}
                                </span>
                              )}
                              {notification.delivered_file_name && (
                                <span className="inline-block bg-green-100 text-green-600 text-xs px-2 py-0.5 rounded mb-1">
                                  {getCleanFileName(notification.delivered_file_name || '')}
                                </span>
                              )}
                            </div>
                          )}
                          
                          {/* Status and Time */}
                          <div className="flex justify-between items-center mt-1">
                            <span className="text-xs text-gray-500">{formatDate(notification.created_at)}</span>
                            {notification.status && (
                              <span className={`text-xs px-2 py-0.5 rounded ${
                                notification.status === 'approved' ? 'bg-green-100 text-green-800' :
                                notification.status === 'changes_requested' ? 'bg-amber-100 text-amber-800' :
                                notification.status === 'delivered' ? 'bg-blue-100 text-blue-800' :
                                'bg-gray-100 text-gray-800'
                              }`}>
                                {notification.status.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
            
            {/* Footer */}
            {notifications.length > 0 && (
              <div className="p-2 border-t border-gray-200 text-center sticky bottom-0 bg-white">
                <p className="text-xs text-gray-500">Showing {notifications.length} notifications</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      
      {/* Global styles for custom scrollbar */}
      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f1f1f1;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #d1d5db;
          border-radius: 20px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #9ca3af;
        }
      `}</style>
    </div>
  );
}
