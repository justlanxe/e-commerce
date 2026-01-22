import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';

const COLOR_OPTIONS = [
  { value: 'natural', label: 'Natural' },
  { value: 'black', label: 'Black' },
  { value: 'white', label: 'White' },
  { value: 'navy', label: 'Navy' },
  { value: 'gray', label: 'Gray' },
  { value: 'red', label: 'Red' },
  { value: 'blue', label: 'Blue' },
  { value: 'green', label: 'Green' },
  { value: 'yellow', label: 'Yellow' },
  { value: 'pink', label: 'Pink' },
];

const SIZE_OPTIONS = [
  { value: 'XS', label: 'XS' },
  { value: 'S', label: 'S' },
  { value: 'M', label: 'M' },
  { value: 'L', label: 'L' },
  { value: 'XL', label: 'XL' },
  { value: 'XXL', label: 'XXL' },
  { value: 'One Size', label: 'One Size' },
];

const AddProductForm = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    description: '',
    base_price: '',
    category: 'other',
    rating: '0',
    review_count: '0',
    is_active: true,
  });

  const [imageUrls, setImageUrls] = useState<string[]>(['']);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [defaultStock, setDefaultStock] = useState(10);
  const [defaultPriceAdjustment, setDefaultPriceAdjustment] = useState(0);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value
    }));
  };

  const handleImageUrlChange = (index: number, value: string) => {
    const newUrls = [...imageUrls];
    newUrls[index] = value;
    setImageUrls(newUrls);
  };

  const addImageUrl = () => {
    setImageUrls([...imageUrls, '']);
  };

  const removeImageUrl = (index: number) => {
    if (imageUrls.length > 1) {
      setImageUrls(imageUrls.filter((_, i) => i !== index));
    } else {
      setImageUrls(['']);
    }
  };

  const toggleColor = (color: string) => {
    setSelectedColors(prev => 
      prev.includes(color) 
        ? prev.filter(c => c !== color)
        : [...prev, color]
    );
  };

  const toggleSize = (size: string) => {
    setSelectedSizes(prev => 
      prev.includes(size) 
        ? prev.filter(s => s !== size)
        : [...prev, size]
    );
  };

  // Generate variant combinations for display
  const getVariantCombinations = () => {
    const colors = selectedColors.length > 0 ? selectedColors : [''];
    const sizes = selectedSizes.length > 0 ? selectedSizes : [''];
    
    const combinations: { color: string; size: string }[] = [];
    for (const color of colors) {
      for (const size of sizes) {
        combinations.push({ color, size });
      }
    }
    return combinations;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    try {
      // Filter out empty image URLs
      const validImageUrls = imageUrls.filter(url => url.trim() !== '');
      
      // Create product
      const productData = {
        name: formData.name,
        description: formData.description,
        base_price: parseFloat(formData.base_price),
        category: formData.category,
        image_urls: validImageUrls,
        image_url: validImageUrls[0] || '',
        rating: parseFloat(formData.rating),
        review_count: parseInt(formData.review_count),
        is_active: formData.is_active,
      };

      const productResponse = await api.post('/products/', productData);
      const productId = productResponse.data.id;

      // Generate and create variants from selected colors and sizes
      const colors = selectedColors.length > 0 ? selectedColors : [''];
      const sizes = selectedSizes.length > 0 ? selectedSizes : [''];
      
      for (const color of colors) {
        for (const size of sizes) {
          await api.post('/variants/', {
            product: productId,
            color: color || null,
            size: size || null,
            stock_quantity: defaultStock,
            price_adjustment: defaultPriceAdjustment,
            is_available: true,
          });
        }
      }

      setSuccess(true);
      alert('Product created successfully!');
      
      // Reset form
      setFormData({
        name: '',
        description: '',
        base_price: '',
        category: 'other',
        rating: '0',
        review_count: '0',
        is_active: true,
      });
      setImageUrls(['']);
      setSelectedColors([]);
      setSelectedSizes([]);
      setDefaultStock(10);
      setDefaultPriceAdjustment(0);

    } catch (err: any) {
      console.error('Error creating product:', err);
      setError(err.response?.data?.detail || err.message || 'Failed to create product');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '800px', margin: '20px auto', padding: '20px', border: '1px solid #ccc' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1>Add New Product</h1>
        <button
          type="button"
          onClick={() => navigate('/admin/products')}
          style={{ padding: '8px 16px', background: '#17a2b8', color: 'white', border: 'none', cursor: 'pointer', borderRadius: '4px' }}
        >
          View All Products
        </button>
      </div>
      
      {error && <div style={{ padding: '10px', background: '#fee', color: '#c00', marginBottom: '10px' }}>{error}</div>}
      {success && <div style={{ padding: '10px', background: '#efe', color: '#060', marginBottom: '10px' }}>Product created successfully!</div>}

      <form onSubmit={handleSubmit}>
        <h2>Product Information</h2>
        
        <div style={{ marginBottom: '15px' }}>
          <label>Name *</label><br />
          <input
            type="text"
            name="name"
            value={formData.name}
            onChange={handleInputChange}
            required
            style={{ width: '100%', padding: '8px' }}
          />
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label>Description *</label><br />
          <textarea
            name="description"
            value={formData.description}
            onChange={handleInputChange}
            required
            rows={4}
            style={{ width: '100%', padding: '8px' }}
          />
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label>Base Price *</label><br />
          <input
            type="number"
            name="base_price"
            value={formData.base_price}
            onChange={handleInputChange}
            required
            step="0.01"
            min="0.01"
            style={{ width: '100%', padding: '8px' }}
          />
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label>Category *</label><br />
          <select
            name="category"
            value={formData.category}
            onChange={handleInputChange}
            style={{ width: '100%', padding: '8px' }}
          >
            <option value="tote-bags">Tote Bags</option>
            <option value="mugs">Mugs</option>
            <option value="shirts">Shirts</option>
            <option value="hoodies">Hoodies</option>
            <option value="hats">Hats</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label>Image URLs</label><br />
          {imageUrls.map((url, index) => (
            <div key={index} style={{ display: 'flex', gap: '10px', marginBottom: '8px' }}>
              <input
                type="url"
                value={url}
                onChange={(e) => handleImageUrlChange(index, e.target.value)}
                placeholder={index === 0 ? "Primary image URL" : `Image URL ${index + 1}`}
                style={{ flex: 1, padding: '8px' }}
              />
              <button
                type="button"
                onClick={() => removeImageUrl(index)}
                style={{ padding: '8px 12px', background: '#dc3545', color: 'white', border: 'none', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addImageUrl}
            style={{ padding: '8px 16px', background: '#17a2b8', color: 'white', border: 'none', cursor: 'pointer', marginTop: '5px' }}
          >
            + Add Image
          </button>
          <small style={{ display: 'block', marginTop: '5px', color: '#666' }}>First image will be used as the primary/thumbnail image</small>
        </div>

        <div style={{ marginBottom: '15px' }}>
          <label>
            <input
              type="checkbox"
              name="is_active"
              checked={formData.is_active}
              onChange={handleInputChange}
            />
            {' '}Active
          </label>
        </div>

        <h2>Variants</h2>
        <p style={{ color: '#666', marginBottom: '15px' }}>
          Select colors and sizes below. A variant will be created for each combination.
        </p>

        {/* Colors Selection */}
        <div style={{ marginBottom: '20px', padding: '15px', border: '1px solid #ddd', borderRadius: '8px' }}>
          <h3 style={{ marginBottom: '10px' }}>Colors (select multiple)</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {COLOR_OPTIONS.map(color => (
              <label
                key={color.value}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 12px',
                  border: selectedColors.includes(color.value) ? '2px solid #007bff' : '2px solid #ddd',
                  borderRadius: '20px',
                  cursor: 'pointer',
                  background: selectedColors.includes(color.value) ? '#e7f1ff' : 'white',
                  transition: 'all 0.2s',
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedColors.includes(color.value)}
                  onChange={() => toggleColor(color.value)}
                  style={{ display: 'none' }}
                />
                <span
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '50%',
                    background: color.value === 'natural' ? '#f5f5dc' : color.value,
                    border: color.value === 'white' ? '1px solid #ddd' : 'none',
                  }}
                />
                {color.label}
              </label>
            ))}
          </div>
        </div>

        {/* Sizes Selection */}
        <div style={{ marginBottom: '20px', padding: '15px', border: '1px solid #ddd', borderRadius: '8px' }}>
          <h3 style={{ marginBottom: '10px' }}>Sizes (select multiple)</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            {SIZE_OPTIONS.map(size => (
              <label
                key={size.value}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '8px 16px',
                  border: selectedSizes.includes(size.value) ? '2px solid #007bff' : '2px solid #ddd',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  background: selectedSizes.includes(size.value) ? '#e7f1ff' : 'white',
                  fontWeight: selectedSizes.includes(size.value) ? 'bold' : 'normal',
                  transition: 'all 0.2s',
                  minWidth: '50px',
                }}
              >
                <input
                  type="checkbox"
                  checked={selectedSizes.includes(size.value)}
                  onChange={() => toggleSize(size.value)}
                  style={{ display: 'none' }}
                />
                {size.label}
              </label>
            ))}
          </div>
        </div>

        {/* Default Values for Variants */}
        <div style={{ marginBottom: '20px', padding: '15px', border: '1px solid #ddd', borderRadius: '8px' }}>
          <h3 style={{ marginBottom: '10px' }}>Default Variant Settings</h3>
          <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div>
              <label>Stock Quantity per Variant</label><br />
              <input
                type="number"
                value={defaultStock}
                onChange={(e) => setDefaultStock(parseInt(e.target.value) || 0)}
                min="0"
                style={{ padding: '8px', width: '120px' }}
              />
            </div>
            <div>
              <label>Price Adjustment</label><br />
              <input
                type="number"
                value={defaultPriceAdjustment}
                onChange={(e) => setDefaultPriceAdjustment(parseFloat(e.target.value) || 0)}
                step="0.01"
                style={{ padding: '8px', width: '120px' }}
              />
            </div>
          </div>
        </div>

        {/* Preview of variants to be created */}
        <div style={{ marginBottom: '20px', padding: '15px', background: '#f8f9fa', borderRadius: '8px' }}>
          <h3 style={{ marginBottom: '10px' }}>
            Variants to be created: {getVariantCombinations().length}
          </h3>
          {getVariantCombinations().length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {getVariantCombinations().slice(0, 20).map((combo, idx) => (
                <span
                  key={idx}
                  style={{
                    padding: '4px 10px',
                    background: '#fff',
                    border: '1px solid #ddd',
                    borderRadius: '4px',
                    fontSize: '13px',
                  }}
                >
                  {combo.color || 'No color'} / {combo.size || 'No size'}
                </span>
              ))}
              {getVariantCombinations().length > 20 && (
                <span style={{ padding: '4px 10px', color: '#666' }}>
                  +{getVariantCombinations().length - 20} more...
                </span>
              )}
            </div>
          )}
        </div>

        <div>
          <button
            type="submit"
            disabled={loading}
            style={{ padding: '10px 30px', background: '#28a745', color: 'white', border: 'none', cursor: loading ? 'not-allowed' : 'pointer', marginRight: '10px' }}
          >
            {loading ? 'Creating...' : 'Create Product'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            style={{ padding: '10px 30px', background: '#6c757d', color: 'white', border: 'none', cursor: 'pointer' }}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
};

export default AddProductForm;
