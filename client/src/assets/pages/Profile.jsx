import { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Card, Button } from '../../components/ui';
import facilities from '../data/facilities';
import { apiUrl } from '../../api';
import './Profile.css';

function Profile() {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [profilePicture, setProfilePicture] = useState(null);
  const [profilePictureFile, setProfilePictureFile] = useState(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [allFacilities, setAllFacilities] = useState(facilities);
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const [loadingFavorites, setLoadingFavorites] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Fetch user's profile data and favorites on mount
  useEffect(() => {
    fetchProfileData();
  }, []);

  async function fetchProfileData() {
    try {
      setLoadingFavorites(true);
      const response = await fetch(apiUrl('/api/profile'), {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to load profile');
      }

      const data = await response.json();
      if (data.profilePicture) {
        setProfilePicture(data.profilePicture);
      }
      setFavorites(data.favorites || []);
    } catch (err) {
      console.error('Error fetching profile:', err);
      setError('Failed to load profile data');
    } finally {
      setLoadingFavorites(false);
    }
  }

  function handleProfilePictureChange(e) {
    const file = e.target.files[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        setError('Please select an image file');
        return;
      }
      // Validate file size (5MB max)
      if (file.size > 5 * 1024 * 1024) {
        setError('Image size must be less than 5MB');
        return;
      }
      setProfilePictureFile(file);
      setError('');
      // Show preview
      const reader = new FileReader();
      reader.onload = (event) => {
        setProfilePicture(event.target.result);
      };
      reader.readAsDataURL(file);
    }
  }

  async function handleUploadPicture() {
    if (!profilePictureFile) {
      setError('No image selected');
      return;
    }

    try {
      setUploadingPicture(true);
      setError('');
      const formData = new FormData();
      formData.append('picture', profilePictureFile);

      const response = await fetch(apiUrl('/api/profile/picture'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Failed to upload picture');
      }

      const data = await response.json();
      // Update profile picture with the new URL
      console.log('Upload response:', data);
      console.log('Setting profilePicture to:', data.profilePicture);
      setProfilePicture(data.profilePicture);
      setImageLoadError(false);
      setSuccess('Profile picture updated successfully!');
      setProfilePictureFile(null);
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      console.error('Error uploading picture:', err);
      setError('Failed to upload profile picture');
    } finally {
      setUploadingPicture(false);
    }
  }

  function handleImageLoadError() {
    console.error('Failed to load profile picture image');
    setImageLoadError(true);
    setError('Failed to load profile picture image');
  }

  async function handleAddFavorite(facilityId) {
    try {
      const response = await fetch(apiUrl('/api/profile/favorites'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ facilityId }),
      });

      if (!response.ok) {
        throw new Error('Failed to add favorite');
      }

      setFavorites([...favorites, facilityId]);
      setSuccess('Facility added to favorites!');
      setTimeout(() => setSuccess(''), 2000);
    } catch (err) {
      console.error('Error adding favorite:', err);
      setError('Failed to add favorite');
    }
  }

  async function handleRemoveFavorite(facilityId) {
    try {
      const response = await fetch(apiUrl(`/api/profile/favorites/${facilityId}`), {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to remove favorite');
      }

      setFavorites(favorites.filter(id => id !== facilityId));
      setSuccess('Facility removed from favorites!');
      setTimeout(() => setSuccess(''), 2000);
    } catch (err) {
      console.error('Error removing favorite:', err);
      setError('Failed to remove favorite');
    }
  }

  function getFacilityName(facilityId) {
    const facility = allFacilities.find(f => f.id === facilityId);
    return facility ? facility.name : `Facility ${facilityId}`;
  }

  const availableFacilities = allFacilities.filter(f => !favorites.includes(f.id));

  return (
    <div className="profile-container">
      <h1>My Profile</h1>

      {error && <div className="profile-error">{error}</div>}
      {success && <div className="profile-success">{success}</div>}

      <div className="profile-content">
        {/* Profile Picture Section */}
        <Card className="profile-card profile-picture-card">
          <h2>Profile Picture</h2>
          <div className="profile-picture-section">
            <div className="profile-picture-display">
              {profilePicture ? (
                <img 
                  src={profilePicture} 
                  alt={user?.name} 
                  className="profile-picture-img" 
                  onError={handleImageLoadError}
                />
              ) : (
                <div className="profile-picture-placeholder">
                  <span>{user?.name?.charAt(0).toUpperCase()}</span>
                </div>
              )}
            </div>
            <div className="profile-picture-controls">
              <input
                type="file"
                accept="image/*"
                onChange={handleProfilePictureChange}
                id="picture-input"
                className="profile-picture-input"
              />
              <label htmlFor="picture-input" className="profile-picture-label">
                Choose Image
              </label>
              {profilePictureFile && (
                <Button 
                  onClick={handleUploadPicture}
                  disabled={uploadingPicture}
                  className="profile-upload-btn"
                >
                  {uploadingPicture ? 'Uploading...' : 'Upload Picture'}
                </Button>
              )}
              <p className="profile-picture-hint">Supports JPG, PNG, GIF. Max 5MB.</p>
            </div>
          </div>
        </Card>

        {/* User Info Section */}
        <Card className="profile-card profile-info-card">
          <h2>Account Information</h2>
          <div className="profile-info">
            <div className="profile-info-item">
              <label>Name</label>
              <p>{user?.name}</p>
            </div>
            <div className="profile-info-item">
              <label>Email</label>
              <p>{user?.email}</p>
            </div>
            <div className="profile-info-item">
              <label>Role</label>
              <p className="role-badge">{user?.role}</p>
            </div>
          </div>
        </Card>

        {/* Favorite Facilities Section */}
        <Card className="profile-card profile-favorites-card">
          <h2>Favorite Facilities</h2>
          
          {loadingFavorites ? (
            <p className="loading-text">Loading your favorites...</p>
          ) : (
            <>
              {favorites.length > 0 && (
                <div className="favorites-list">
                  <h3>Your Favorites</h3>
                  <div className="facilities-grid">
                    {favorites.map(facilityId => (
                      <div key={facilityId} className="facility-item favorite">
                        <div className="facility-item-content">
                          <h4>{getFacilityName(facilityId)}</h4>
                          <Button
                            onClick={() => handleRemoveFavorite(facilityId)}
                            className="remove-favorite-btn"
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {availableFacilities.length > 0 && (
                <div className="available-list">
                  <h3>Add to Favorites</h3>
                  <div className="facilities-grid">
                    {availableFacilities.map(facility => (
                      <div key={facility.id} className="facility-item available">
                        <div className="facility-item-content">
                          <h4>{facility.name}</h4>
                          <p className="facility-description">{facility.description}</p>
                          <Button
                            onClick={() => handleAddFavorite(facility.id)}
                            className="add-favorite-btn"
                          >
                            Add to Favorites
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {favorites.length === 0 && availableFacilities.length === 0 && (
                <p className="no-facilities">No facilities found</p>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

export default Profile;
