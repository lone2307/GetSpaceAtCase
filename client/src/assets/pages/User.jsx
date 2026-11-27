// Map page component
// this is the main page where users can see facilities on a map
import { useState } from "react";
import { isFacilityOpenNow, useMinuteTick } from "../../utils/facilityHours";
import { useNavigate } from 'react-router-dom';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, ZoomControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import './User.css';
import facilities from '../data/facilities';
import { Button, Card } from '../../components/ui';

// function to create marker icons
function createIcon(color) {
  if (color === 'blue') {
    return new L.Icon({
      iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
      iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
    });
  } else {
    return new L.Icon({
      iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-' + color + '.png',
      iconRetinaUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-' + color + '.png',
      shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
      iconSize: [25, 41],
      iconAnchor: [12, 41],
      popupAnchor: [1, -34],
    });
  }
}

// create icons
const blueIcon = createIcon('blue');
const greenIcon = createIcon('green');
const orangeIcon = createIcon('orange');
const redIcon = createIcon('red');

// component that handles moving the map
function MapController(props) {
  const map = useMap();
  const selectedFacility = props.selectedFacility;
  
  if (selectedFacility !== null) {
    // fly to the selected facility
    map.flyTo(selectedFacility.position, 17, { duration: 0.5 });
  }
  
  return null;
}

function User() {
  // state variables
  const [selectedFacility, setSelectedFacility] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  useMinuteTick();

  // filter facilities based on what user types in search box
  function getFilteredFacilities() {
    // if search is empty, return all facilities
    if (searchQuery === '' || searchQuery === null) {
      return facilities;
    }
    
    // convert to lowercase for comparison
    const query = searchQuery.toLowerCase();
    
    // filter the facilities array using a loop
    const results = [];
    for (let i = 0; i < facilities.length; i++) {
      const facility = facilities[i];
      const name = facility.name.toLowerCase();
      const description = facility.description.toLowerCase();
      
      // check if name matches
      let matchFound = false;
      if (name.includes(query)) {
        matchFound = true;
      }
      // check if description matches
      if (description.includes(query)) {
        matchFound = true;
      }
      // check tags
      for (let j = 0; j < facility.tags.length; j++) {
        if (facility.tags[j].toLowerCase().includes(query)) {
          matchFound = true;
        }
      }
      
      if (matchFound) {
        results.push(facility);
      }
    }
    
    return results;
  }

  // get the right icon color for a facility
  function getMarkerIcon(facility) {
    // if this facility is selected, make it blue
    if (selectedFacility !== null) {
      if (selectedFacility.id === facility.id) {
        return blueIcon;
      }
    }
    
    // otherwise color based on category
    if (facility.category === 'courts') {
      return orangeIcon;
    } else if (facility.category === 'fitness') {
      return redIcon;
    } else if (facility.category === 'outdoor') {
      return greenIcon;
    } else {
      // default to red if category not found
      return redIcon;
    }
  }

  // when user clicks on a marker on the map
  function handleMarkerClick(facility) {
    console.log('clicked on: ' + facility.name); // for debugging
    setSelectedFacility(facility);
  }

  // when user wants to see full details
  function handleViewDetails(id) {
    const url = '/facility/' + id;
    navigate(url);
  }

  // when user clicks back button
  function handleBackToList() {
    setSelectedFacility(null);
  }

  // get badge color class based on category
  function getBadgeClass(category) {
    let badgeClass = 'badge ';
    if (category === 'courts') {
      badgeClass = badgeClass + 'badge-orange';
    } else if (category === 'fitness') {
      badgeClass = badgeClass + 'badge-blue';
    } else if (category === 'outdoor') {
      badgeClass = badgeClass + 'badge-green';
    } else {
      badgeClass = badgeClass + 'badge-gray';
    }
    return badgeClass;
  }

  // get open/closed badge class
  function getStatusBadgeClass(isOpen) {
    if (isOpen === true) {
      return 'badge badge-success';
    } else {
      return 'badge badge-danger';
    }
  }

  // get the filtered list
  const filteredFacilities = getFilteredFacilities();

  return (
    <div className="map-page">
      {/* left sidebar */}
      <aside className="map-sidebar">
        <div className="sidebar-header">
          <h2>Facilities</h2>
          <p className="sidebar-subtitle">Find a space on campus</p>
        </div>

        {/* search input */}
        <div className="sidebar-search">
          <input
            type="text"
            placeholder="Search facilities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
        </div>

        {/* main content area */}
        <div className="sidebar-content">
          {selectedFacility !== null ? (
            // show the selected facility info
            <div className="selected-facility">
              <button className="back-button" onClick={handleBackToList}>
                ← Back to list
              </button>
              
              <Card variant="flat" padding="none" className="facility-detail-card">
                <div className="facility-detail-header">
                  <h3>{selectedFacility.name}</h3>
                  <div className="facility-badges">
                    <span className={getBadgeClass(selectedFacility.category)}>
                      {selectedFacility.category}
                    </span>
                    <span className={getStatusBadgeClass(isFacilityOpenNow(selectedFacility))}>
                      {isFacilityOpenNow(selectedFacility) ? 'Open' : 'Closed'}
                    </span>
                  </div>
                </div>
                
                <div className="facility-detail-body">
                  <p className="facility-description">{selectedFacility.fullDescription}</p>
                  
                  <div className="facility-info-section">
                    <h4>Hours</h4>
                    <div className="hours-list">
                      <div className="hours-item">
                        <span>Weekdays:</span>
                        <span>{selectedFacility.hours.weekday}</span>
                      </div>
                      <div className="hours-item">
                        <span>Weekends:</span>
                        <span>{selectedFacility.hours.weekend}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="facility-info-section">
                    <h4>Capacity</h4>
                    <p>{selectedFacility.capacity}</p>
                  </div>
                  
                  <div className="facility-info-section">
                    <h4>Amenities</h4>
                    <div className="amenities-list">
                      {selectedFacility.amenities.map((amenity, index) => {
                        return <span key={index} className="amenity-tag">{amenity}</span>;
                      })}
                    </div>
                  </div>
                </div>
                
                <div className="facility-detail-footer">
                  <Button 
                    variant="primary" 
                    fullWidth
                    onClick={() => handleViewDetails(selectedFacility.id)}
                  >
                    View Full Details
                  </Button>
                </div>
              </Card>
            </div>
          ) : (
            // show list of all facilities
            <div className="facility-list">
              {filteredFacilities.length === 0 ? (
                <div className="empty-state">
                  <p>No facilities found</p>
                  <span>Try a different search</span>
                </div>
              ) : (
                // loop through and show each facility
                filteredFacilities.map((facility) => {
                  const openNow = isFacilityOpenNow(facility);
                  return (
                    <Card
                      key={facility.id}
                      variant="outlined"
                      padding="medium"
                      hoverable
                      onClick={() => handleMarkerClick(facility)}
                      className="facility-card"
                    >
                      <div className="facility-card-header">
                        <h4>{facility.name}</h4>
                        <span className={getStatusBadgeClass(openNow)}>
                          {openNow ? 'Open' : 'Closed'}
                        </span>
                      </div>
                      <p className="facility-card-description">{facility.description}</p>
                      <div className="facility-card-footer">
                        <span className={getBadgeClass(facility.category)}>
                          {facility.category}
                        </span>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* legend at the bottom */}
        <div className="sidebar-legend">
          <h5>Map Legend</h5>
          <div className="legend-items">
            <div className="legend-item">
              <span className="legend-marker legend-marker-orange"></span>
              <span>Courts</span>
            </div>
            <div className="legend-item">
              <span className="legend-marker legend-marker-red"></span>
              <span>Fitness</span>
            </div>
            <div className="legend-item">
              <span className="legend-marker legend-marker-green"></span>
              <span>Outdoor</span>
            </div>
            <div className="legend-item">
              <span className="legend-marker legend-marker-blue"></span>
              <span>Selected</span>
            </div>
          </div>
        </div>
      </aside>

      {/* the actual map */}
      <div className="map-container">
        <MapContainer
          center={[41.5045, -81.6060]} // cwru campus coordinates
          zoom={15}
          style={{ width: '100%', height: '100%' }}
          zoomControl={false}
        >
          <ZoomControl position="bottomright" />
          <TileLayer
            attribution='&copy; OpenStreetMap'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapController selectedFacility={selectedFacility} />
          
          {/* render markers for all facilities */}
          {facilities.map((facility) => {
            return (
              <Marker
                key={facility.id}
                position={facility.position}
                icon={getMarkerIcon(facility)}
                eventHandlers={{
                  click: () => handleMarkerClick(facility)
                }}
              />
            );
          })}
        </MapContainer>
        
        {/* show name overlay when facility is selected */}
        {selectedFacility !== null && (
          <div className="map-overlay-info">
            <span>{selectedFacility.name}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default User;
