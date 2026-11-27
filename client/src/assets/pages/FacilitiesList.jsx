// This page shows all the facilities in a grid layout
// users can search and filter by category
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './FacilitiesList.css';
import facilities, { getCategories } from '../data/facilities';
import { Button, Card } from '../../components/ui';
import { isFacilityOpenNow, useMinuteTick } from '../../utils/facilityHours';

function FacilitiesList() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const navigate = useNavigate();
  const categories = getCategories();
  useMinuteTick();

  // filter facilities based on what user searched for
  function getFilteredFacilities() {
    const result = [];
    
    // loop through all facilities
    for (let i = 0; i < facilities.length; i++) {
      const facility = facilities[i];
      let shouldInclude = true;
      
      // check if search query matches
      if (searchQuery !== '' && searchQuery !== null) {
        const query = searchQuery.toLowerCase();
        const name = facility.name.toLowerCase();
        const description = facility.description.toLowerCase();
        
        // check if name or description contains the search query
        let matchesSearch = false;
        if (name.includes(query)) {
          matchesSearch = true;
        }
        if (description.includes(query)) {
          matchesSearch = true;
        }
        
        if (matchesSearch === false) {
          shouldInclude = false;
        }
      }
      
      // check if category matches
      if (selectedCategory !== 'all') {
        if (facility.category !== selectedCategory) {
          shouldInclude = false;
        }
      }
      
      // add to result if it passes all filters
      if (shouldInclude === true) {
        result.push(facility);
      }
    }
    
    console.log('Found ' + result.length + ' facilities'); // debugging
    return result;
  }

  const filteredFacilities = getFilteredFacilities();

  // function to get the badge color class for each category
  function getCategoryBadgeClass(category) {
    let className = 'list-badge ';
    if (category === 'courts') {
      className = className + 'badge-orange';
    } else if (category === 'fitness') {
      className = className + 'badge-blue';
    } else if (category === 'outdoor') {
      className = className + 'badge-green';
    } else {
      className = className + 'badge-gray';
    }
    return className;
  }

  // capitalize first letter of category name
  function capitalizeFirst(str) {
    const firstLetter = str.charAt(0);
    const rest = str.slice(1);
    const result = firstLetter.toUpperCase() + rest;
    return result;
  }

  // clear all filters
  function clearFilters() {
    setSearchQuery('');
    setSelectedCategory('all');
  }

  // go to facility detail page
  function goToFacility(facilityId) {
    const url = '/facility/' + facilityId;
    navigate(url);
  }

  // get the filter button class
  function getFilterButtonClass(category) {
    if (selectedCategory === category) {
      return 'filter-btn filter-btn-active';
    } else {
      return 'filter-btn';
    }
  }

  return (
    <div className="facilities-list-page">
      {/* page header */}
      <header className="page-header">
        <h1>Campus Facilities</h1>
        <p>Explore all athletic and recreational facilities at CWRU</p>
      </header>

      {/* search and filter section */}
      <div className="filters-bar">
        <div className="search-wrapper">
          <input
            type="text"
            placeholder="Search facilities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
        </div>

        {/* category filter buttons */}
        <div className="category-filter">
          <button
            className={getFilterButtonClass('all')}
            onClick={() => setSelectedCategory('all')}
          >
            All
          </button>
          {categories.map((category) => {
            return (
              <button
                key={category}
                className={getFilterButtonClass(category)}
                onClick={() => setSelectedCategory(category)}
              >
                {capitalizeFirst(category)}
              </button>
            );
          })}
        </div>
      </div>

      {/* show how many results */}
      <div className="results-info">
        <span>{filteredFacilities.length} facilities found</span>
      </div>

      {/* show the facilities grid or empty state */}
      {filteredFacilities.length === 0 ? (
        <div className="empty-state">
          <h3>No facilities found</h3>
          <p>Try a different search</p>
          <Button variant="secondary" onClick={clearFilters}>
            Clear Filters
          </Button>
        </div>
      ) : (
        <div className="facilities-grid">
          {filteredFacilities.map((facility) => {
            const openNow = isFacilityOpenNow(facility);
            let statusClass = 'list-badge ';
            if (openNow === true) {
              statusClass = statusClass + 'badge-success';
            } else {
              statusClass = statusClass + 'badge-danger';
            }
            
            return (
              <Card
                key={facility.id}
                variant="elevated"
                padding="none"
                hoverable
                onClick={() => goToFacility(facility.id)}
                className="facility-grid-card"
              >
                {/* image placeholder (add real images later) */}
                <div className="card-image-placeholder">
                  <span>{facility.category}</span>
                </div>

                <div className="card-content">
                  <div className="card-header">
                    <h3>{facility.name}</h3>
                    <span className={statusClass}>
                      {openNow ? 'Open' : 'Closed'}
                    </span>
                  </div>
                  
                  <p className="card-description">{facility.description}</p>
                  
                  <div className="card-meta">
                    <span className={getCategoryBadgeClass(facility.category)}>
                      {facility.category}
                    </span>
                  </div>

                  <div className="card-footer">
                    <span className="hours-preview">
                      Hours: {facility.hours.weekday}
                    </span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default FacilitiesList;
