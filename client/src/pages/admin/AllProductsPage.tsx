import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';

interface Product {
  id: number;
  name: string;
  slug: string;
  description: string;
  price: number;
  base_price?: number;
  category: string;
  image_url: string;
  in_stock: boolean;
  colors?: string[];
  sizes?: string[];
  rating: number;
  review_count: number;
  is_active: boolean;
  variant_count?: number;
  variants?: ProductVariant[];
  created_at?: string;
  updated_at?: string;
}

interface ProductVariant {
  id: number;
  product: number;
  sku: string;
  color: string | null;
  size: string | null;
  price: number;
  price_adjustment: number;
  stock_quantity: number;
  is_available: boolean;
}

interface PaginatedResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Product[];
}

const CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'tote-bags', label: 'Tote Bags' },
  { value: 'mugs', label: 'Mugs' },
  { value: 'shirts', label: 'Shirts' },
  { value: 'hoodies', label: 'Hoodies' },
  { value: 'hats', label: 'Hats' },
  { value: 'other', label: 'Other' },
];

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

const AllProductsPage = () => {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const pageSize = 10;
  
  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('-created_at');
  
  // Editing state
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editFormData, setEditFormData] = useState<Partial<Product>>({});
  const [expandedProductId, setExpandedProductId] = useState<number | null>(null);
  const [variantsData, setVariantsData] = useState<{ [key: number]: ProductVariant[] }>({});
  const [editingVariantId, setEditingVariantId] = useState<number | null>(null);
  const [editVariantData, setEditVariantData] = useState<Partial<ProductVariant>>({});
  
  // New variant state
  const [addingVariantForProduct, setAddingVariantForProduct] = useState<number | null>(null);
  const [newVariantData, setNewVariantData] = useState<Partial<ProductVariant>>({
    color: '',
    size: '',
    stock_quantity: 10,
    price_adjustment: 0,
    is_available: true,
  });
  
  // Bulk actions
  const [selectedProducts, setSelectedProducts] = useState<number[]>([]);

  useEffect(() => {
    fetchProducts();
  }, [currentPage, searchQuery, categoryFilter, activeFilter, sortBy]);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = {
        page: currentPage,
        page_size: pageSize,
        ordering: sortBy,
      };
      
      if (searchQuery) params.search = searchQuery;
      if (categoryFilter) params.category = categoryFilter;
      
      const response = await api.get('/products/', { params });
      
      let productsData: Product[] = [];
      let total = 0;
      
      if (response.data.results) {
        // Paginated response
        productsData = response.data.results;
        total = response.data.count;
      } else {
        // Array response
        productsData = response.data;
        total = productsData.length;
      }
      
      // Apply active filter on frontend if needed
      if (activeFilter === 'active') {
        productsData = productsData.filter(p => p.is_active);
      } else if (activeFilter === 'inactive') {
        productsData = productsData.filter(p => !p.is_active);
      }
      
      setProducts(productsData);
      setTotalItems(total);
      setTotalPages(Math.ceil(total / pageSize));
    } catch (err: any) {
      console.error('Error fetching products:', err);
      setError(err.response?.data?.detail || 'Failed to fetch products');
    } finally {
      setLoading(false);
    }
  };

  const fetchProductVariants = async (productId: number) => {
    try {
      const response = await api.get(`/variants/?product=${productId}`);
      setVariantsData(prev => ({ ...prev, [productId]: response.data }));
    } catch (err) {
      console.error('Error fetching variants:', err);
    }
  };

  const handleToggleExpand = async (productId: number) => {
    if (expandedProductId === productId) {
      setExpandedProductId(null);
    } else {
      setExpandedProductId(productId);
      if (!variantsData[productId]) {
        await fetchProductVariants(productId);
      }
    }
  };

  const handleEditClick = (product: Product) => {
    setEditingProductId(product.id);
    setEditFormData({
      name: product.name,
      description: product.description,
      base_price: product.base_price || product.price,
      category: product.category,
      is_active: product.is_active,
    });
  };

  const handleCancelEdit = () => {
    setEditingProductId(null);
    setEditFormData({});
  };

  const handleSaveEdit = async (productId: number) => {
    try {
      await api.patch(`/products/${productId}/`, editFormData);
      setSuccess('Product updated successfully!');
      setEditingProductId(null);
      setEditFormData({});
      fetchProducts();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      console.error('Error updating product:', err);
      setError(err.response?.data?.detail || 'Failed to update product');
      setTimeout(() => setError(null), 5000);
    }
  };

  const handleDeleteProduct = async (productId: number, productName: string) => {
    if (!window.confirm(`Are you sure you want to deactivate "${productName}"? This will set it as inactive but preserve order history.`)) {
      return;
    }
    
    try {
      // Soft delete - just set is_active to false
      await api.patch(`/products/${productId}/`, { is_active: false });
      setSuccess('Product deactivated successfully!');
      fetchProducts();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      console.error('Error deactivating product:', err);
      setError(err.response?.data?.detail || 'Failed to deactivate product');
      setTimeout(() => setError(null), 5000);
    }
  };

  const handleEditVariantClick = (variant: ProductVariant) => {
    setEditingVariantId(variant.id);
    setEditVariantData({
      stock_quantity: variant.stock_quantity,
      price_adjustment: variant.price_adjustment,
      is_available: variant.is_available,
    });
  };

  const handleCancelVariantEdit = () => {
    setEditingVariantId(null);
    setEditVariantData({});
  };

  const handleSaveVariantEdit = async (variantId: number, productId: number) => {
    try {
      await api.patch(`/variants/${variantId}/`, editVariantData);
      setSuccess('Variant updated successfully!');
      setEditingVariantId(null);
      setEditVariantData({});
      await fetchProductVariants(productId);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      console.error('Error updating variant:', err);
      setError(err.response?.data?.detail || 'Failed to update variant');
      setTimeout(() => setError(null), 5000);
    }
  };

  const handleAddVariantClick = (productId: number) => {
    setAddingVariantForProduct(productId);
    setNewVariantData({
      color: '',
      size: '',
      stock_quantity: 10,
      price_adjustment: 0,
      is_available: true,
    });
  };

  const handleCancelAddVariant = () => {
    setAddingVariantForProduct(null);
    setNewVariantData({
      color: '',
      size: '',
      stock_quantity: 10,
      price_adjustment: 0,
      is_available: true,
    });
  };

  const handleSaveNewVariant = async (productId: number) => {
    try {
      await api.post('/variants/', {
        product: productId,
        color: newVariantData.color || null,
        size: newVariantData.size || null,
        stock_quantity: newVariantData.stock_quantity,
        price_adjustment: newVariantData.price_adjustment,
        is_available: newVariantData.is_available,
      });
      setSuccess('Variant added successfully!');
      setAddingVariantForProduct(null);
      setNewVariantData({
        color: '',
        size: '',
        stock_quantity: 10,
        price_adjustment: 0,
        is_available: true,
      });
      await fetchProductVariants(productId);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      console.error('Error adding variant:', err);
      setError(err.response?.data?.detail || 'Failed to add variant');
      setTimeout(() => setError(null), 5000);
    }
  };

  const handleToggleSelect = (productId: number) => {
    setSelectedProducts(prev =>
      prev.includes(productId)
        ? prev.filter(id => id !== productId)
        : [...prev, productId]
    );
  };

  const handleSelectAll = () => {
    if (selectedProducts.length === products.length) {
      setSelectedProducts([]);
    } else {
      setSelectedProducts(products.map(p => p.id));
    }
  };

  const handleBulkActivate = async () => {
    if (selectedProducts.length === 0) return;
    if (!window.confirm(`Activate ${selectedProducts.length} selected products?`)) return;
    
    try {
      await Promise.all(
        selectedProducts.map(id => api.patch(`/products/${id}/`, { is_active: true }))
      );
      setSuccess(`${selectedProducts.length} products activated!`);
      setSelectedProducts([]);
      fetchProducts();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError('Failed to activate some products');
      setTimeout(() => setError(null), 5000);
    }
  };

  const handleBulkDeactivate = async () => {
    if (selectedProducts.length === 0) return;
    if (!window.confirm(`Deactivate ${selectedProducts.length} selected products?`)) return;
    
    try {
      await Promise.all(
        selectedProducts.map(id => api.patch(`/products/${id}/`, { is_active: false }))
      );
      setSuccess(`${selectedProducts.length} products deactivated!`);
      setSelectedProducts([]);
      fetchProducts();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError('Failed to deactivate some products');
      setTimeout(() => setError(null), 5000);
    }
  };

  const getStockIndicatorColor = (stock: number): string => {
    if (stock === 0) return '#dc3545'; // red
    if (stock <= 5) return '#ffc107'; // yellow
    return '#28a745'; // green
  };

  const getStockIndicatorLabel = (stock: number): string => {
    if (stock === 0) return 'Out of Stock';
    if (stock <= 5) return 'Low Stock';
    return 'In Stock';
  };

  return (
    <div style={{ maxWidth: '1400px', margin: '20px auto', padding: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h1 style={{ margin: 0 }}>All Products - Admin Management</h1>
        <button
          onClick={() => navigate('/admin/add-product')}
          style={{
            padding: '10px 20px',
            background: '#28a745',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            cursor: 'pointer',
            fontWeight: 'bold',
          }}
        >
          + Add New Product
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div style={{ padding: '12px', background: '#fee', color: '#c00', marginBottom: '15px', borderRadius: '4px' }}>
          {error}
        </div>
      )}
      {success && (
        <div style={{ padding: '12px', background: '#efe', color: '#060', marginBottom: '15px', borderRadius: '4px' }}>
          {success}
        </div>
      )}

      {/* Filters and Search */}
      <div style={{ 
        padding: '20px', 
        background: '#f8f9fa', 
        borderRadius: '8px', 
        marginBottom: '20px',
        display: 'flex',
        gap: '15px',
        flexWrap: 'wrap',
        alignItems: 'center',
      }}>
        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', fontWeight: 'bold' }}>Search</label>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search products..."
            style={{ padding: '8px', width: '200px', borderRadius: '4px', border: '1px solid #ddd' }}
          />
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', fontWeight: 'bold' }}>Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setCurrentPage(1);
            }}
            style={{ padding: '8px', width: '150px', borderRadius: '4px', border: '1px solid #ddd' }}
          >
            {CATEGORY_OPTIONS.map(cat => (
              <option key={cat.value} value={cat.value}>{cat.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', fontWeight: 'bold' }}>Status</label>
          <select
            value={activeFilter}
            onChange={(e) => {
              setActiveFilter(e.target.value);
              setCurrentPage(1);
            }}
            style={{ padding: '8px', width: '120px', borderRadius: '4px', border: '1px solid #ddd' }}
          >
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', marginBottom: '5px', fontSize: '14px', fontWeight: 'bold' }}>Sort By</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            style={{ padding: '8px', width: '150px', borderRadius: '4px', border: '1px solid #ddd' }}
          >
            <option value="-created_at">Newest First</option>
            <option value="created_at">Oldest First</option>
            <option value="name">Name (A-Z)</option>
            <option value="-name">Name (Z-A)</option>
            <option value="base_price">Price (Low to High)</option>
            <option value="-base_price">Price (High to Low)</option>
          </select>
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '10px', alignItems: 'flex-end' }}>
          {selectedProducts.length > 0 && (
            <>
              <button
                onClick={handleBulkActivate}
                style={{
                  padding: '8px 16px',
                  background: '#28a745',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                Activate ({selectedProducts.length})
              </button>
              <button
                onClick={handleBulkDeactivate}
                style={{
                  padding: '8px 16px',
                  background: '#dc3545',
                  color: 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                Deactivate ({selectedProducts.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary */}
      <div style={{ marginBottom: '15px', color: '#666', fontSize: '14px' }}>
        Showing {products.length} of {totalItems} products
        {selectedProducts.length > 0 && ` • ${selectedProducts.length} selected`}
      </div>

      {/* Products Table */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>Loading products...</div>
      ) : products.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#666' }}>No products found</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ 
            width: '100%', 
            borderCollapse: 'collapse', 
            background: 'white',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
          }}>
            <thead>
              <tr style={{ background: '#f8f9fa', borderBottom: '2px solid #ddd' }}>
                <th style={{ padding: '12px', textAlign: 'left', width: '40px' }}>
                  <input
                    type="checkbox"
                    checked={selectedProducts.length === products.length && products.length > 0}
                    onChange={handleSelectAll}
                    style={{ cursor: 'pointer' }}
                  />
                </th>
                <th style={{ padding: '12px', textAlign: 'left', width: '60px' }}>Image</th>
                <th style={{ padding: '12px', textAlign: 'left' }}>Name</th>
                <th style={{ padding: '12px', textAlign: 'left' }}>Category</th>
                <th style={{ padding: '12px', textAlign: 'right' }}>Price</th>
                <th style={{ padding: '12px', textAlign: 'center' }}>Variants</th>
                <th style={{ padding: '12px', textAlign: 'center' }}>Status</th>
                <th style={{ padding: '12px', textAlign: 'center', width: '200px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <>
                  {/* Main Product Row */}
                  <tr 
                    key={product.id}
                    style={{ 
                      borderBottom: '1px solid #eee',
                      background: editingProductId === product.id ? '#fffef0' : 'white',
                    }}
                  >
                    <td style={{ padding: '12px' }}>
                      <input
                        type="checkbox"
                        checked={selectedProducts.includes(product.id)}
                        onChange={() => handleToggleSelect(product.id)}
                        style={{ cursor: 'pointer' }}
                      />
                    </td>
                    <td style={{ padding: '12px' }}>
                      {product.image_url ? (
                        <img 
                          src={product.image_url} 
                          alt={product.name}
                          style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '4px' }}
                        />
                      ) : (
                        <div style={{ 
                          width: '50px', 
                          height: '50px', 
                          background: '#f0f0f0', 
                          borderRadius: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '10px',
                          color: '#999',
                        }}>
                          No Image
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {editingProductId === product.id ? (
                        <input
                          type="text"
                          value={editFormData.name || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                          style={{ width: '100%', padding: '6px', border: '1px solid #ddd', borderRadius: '4px' }}
                        />
                      ) : (
                        <div>
                          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>{product.name}</div>
                          <div style={{ fontSize: '12px', color: '#666' }}>ID: {product.id}</div>
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {editingProductId === product.id ? (
                        <select
                          value={editFormData.category || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, category: e.target.value })}
                          style={{ width: '100%', padding: '6px', border: '1px solid #ddd', borderRadius: '4px' }}
                        >
                          {CATEGORY_OPTIONS.filter(c => c.value).map(cat => (
                            <option key={cat.value} value={cat.value}>{cat.label}</option>
                          ))}
                        </select>
                      ) : (
                        <span style={{ 
                          padding: '4px 8px', 
                          background: '#e7f1ff', 
                          borderRadius: '4px', 
                          fontSize: '12px',
                          display: 'inline-block',
                        }}>
                          {CATEGORY_OPTIONS.find(c => c.value === product.category)?.label || product.category}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right' }}>
                      {editingProductId === product.id ? (
                        <input
                          type="number"
                          value={editFormData.base_price || ''}
                          onChange={(e) => setEditFormData({ ...editFormData, base_price: parseFloat(e.target.value) })}
                          step="0.01"
                          style={{ width: '100px', padding: '6px', border: '1px solid #ddd', borderRadius: '4px' }}
                        />
                      ) : (
                        <span style={{ fontWeight: 'bold' }}>₱{Number(product.base_price || product.price || 0).toFixed(2)}</span>
                      )}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'center' }}>
                      <button
                        onClick={() => handleToggleExpand(product.id)}
                        style={{
                          padding: '4px 12px',
                          background: expandedProductId === product.id ? '#007bff' : '#6c757d',
                          color: 'white',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '12px',
                        }}
                      >
                        {product.variant_count ?? (variantsData[product.id]?.length || 0)} variants {expandedProductId === product.id ? '▲' : '▼'}
                      </button>
                    </td>
                    <td style={{ padding: '12px', textAlign: 'center' }}>
                      {editingProductId === product.id ? (
                        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <input
                            type="checkbox"
                            checked={editFormData.is_active || false}
                            onChange={(e) => setEditFormData({ ...editFormData, is_active: e.target.checked })}
                            style={{ cursor: 'pointer' }}
                          />
                          Active
                        </label>
                      ) : (
                        <span style={{
                          padding: '4px 12px',
                          background: product.is_active ? '#d4edda' : '#f8d7da',
                          color: product.is_active ? '#155724' : '#721c24',
                          borderRadius: '12px',
                          fontSize: '12px',
                          fontWeight: 'bold',
                        }}>
                          {product.is_active ? 'Active' : 'Inactive'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'center' }}>
                      {editingProductId === product.id ? (
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                          <button
                            onClick={() => handleSaveEdit(product.id)}
                            style={{
                              padding: '6px 12px',
                              background: '#28a745',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            Save
                          </button>
                          <button
                            onClick={handleCancelEdit}
                            style={{
                              padding: '6px 12px',
                              background: '#6c757d',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                          <button
                            onClick={() => handleEditClick(product)}
                            style={{
                              padding: '6px 12px',
                              background: '#007bff',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => navigate(`/product/${product.id}`)}
                            style={{
                              padding: '6px 12px',
                              background: '#17a2b8',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            View
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(product.id, product.name)}
                            style={{
                              padding: '6px 12px',
                              background: '#dc3545',
                              color: 'white',
                              border: 'none',
                              borderRadius: '4px',
                              cursor: 'pointer',
                              fontSize: '12px',
                            }}
                          >
                            Deactivate
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>

                  {/* Expanded Variants Section */}
                  {expandedProductId === product.id && (
                    <tr key={`${product.id}-variants`}>
                      <td colSpan={8} style={{ padding: '0', background: '#f8f9fa' }}>
                        <div style={{ padding: '20px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                            <h3 style={{ margin: 0 }}>Variants for {product.name}</h3>
                            <button
                              onClick={() => handleAddVariantClick(product.id)}
                              style={{
                                padding: '8px 16px',
                                background: '#28a745',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '13px',
                              }}
                            >
                              + Add Variant
                            </button>
                          </div>

                          {variantsData[product.id] && variantsData[product.id].length > 0 ? (
                            <table style={{ 
                              width: '100%', 
                              borderCollapse: 'collapse',
                              background: 'white',
                              fontSize: '13px',
                            }}>
                              <thead>
                                <tr style={{ background: '#e9ecef', borderBottom: '1px solid #ddd' }}>
                                  <th style={{ padding: '10px', textAlign: 'left' }}>SKU</th>
                                  <th style={{ padding: '10px', textAlign: 'left' }}>Color</th>
                                  <th style={{ padding: '10px', textAlign: 'left' }}>Size</th>
                                  <th style={{ padding: '10px', textAlign: 'right' }}>Price Adj.</th>
                                  <th style={{ padding: '10px', textAlign: 'right' }}>Stock</th>
                                  <th style={{ padding: '10px', textAlign: 'center' }}>Status</th>
                                  <th style={{ padding: '10px', textAlign: 'center' }}>Available</th>
                                  <th style={{ padding: '10px', textAlign: 'center', width: '120px' }}>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {variantsData[product.id].map((variant) => (
                                  <tr 
                                    key={variant.id}
                                    style={{ 
                                      borderBottom: '1px solid #eee',
                                      background: editingVariantId === variant.id ? '#fffef0' : 'white',
                                    }}
                                  >
                                    <td style={{ padding: '10px' }}>{variant.sku}</td>
                                    <td style={{ padding: '10px' }}>
                                      {variant.color ? (
                                        <span style={{ 
                                          display: 'inline-flex', 
                                          alignItems: 'center', 
                                          gap: '6px' 
                                        }}>
                                          <span
                                            style={{
                                              width: '16px',
                                              height: '16px',
                                              borderRadius: '50%',
                                              background: variant.color === 'natural' ? '#f5f5dc' : variant.color,
                                              border: variant.color === 'white' ? '1px solid #ddd' : 'none',
                                              display: 'inline-block',
                                            }}
                                          />
                                          {variant.color}
                                        </span>
                                      ) : (
                                        <span style={{ color: '#999' }}>—</span>
                                      )}
                                    </td>
                                    <td style={{ padding: '10px' }}>
                                      {variant.size || <span style={{ color: '#999' }}>—</span>}
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>
                                      {editingVariantId === variant.id ? (
                                        <input
                                          type="number"
                                          value={editVariantData.price_adjustment ?? ''}
                                          onChange={(e) => setEditVariantData({ 
                                            ...editVariantData, 
                                            price_adjustment: parseFloat(e.target.value) 
                                          })}
                                          step="0.01"
                                          style={{ 
                                            width: '80px', 
                                            padding: '4px', 
                                            border: '1px solid #ddd', 
                                            borderRadius: '4px' 
                                          }}
                                        />
                                      ) : (
                                        <span style={{ 
                                          color: variant.price_adjustment > 0 ? '#28a745' : variant.price_adjustment < 0 ? '#dc3545' : '#666' 
                                        }}>
                                          {variant.price_adjustment > 0 ? '+' : ''}₱{variant.price_adjustment.toFixed(2)}
                                        </span>
                                      )}
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>
                                      {editingVariantId === variant.id ? (
                                        <input
                                          type="number"
                                          value={editVariantData.stock_quantity ?? ''}
                                          onChange={(e) => setEditVariantData({ 
                                            ...editVariantData, 
                                            stock_quantity: parseInt(e.target.value) 
                                          })}
                                          min="0"
                                          style={{ 
                                            width: '70px', 
                                            padding: '4px', 
                                            border: '1px solid #ddd', 
                                            borderRadius: '4px' 
                                          }}
                                        />
                                      ) : (
                                        <span style={{ fontWeight: 'bold' }}>{variant.stock_quantity}</span>
                                      )}
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      <span style={{
                                        padding: '3px 8px',
                                        background: getStockIndicatorColor(variant.stock_quantity),
                                        color: 'white',
                                        borderRadius: '10px',
                                        fontSize: '11px',
                                        fontWeight: 'bold',
                                      }}>
                                        {getStockIndicatorLabel(variant.stock_quantity)}
                                      </span>
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      {editingVariantId === variant.id ? (
                                        <input
                                          type="checkbox"
                                          checked={editVariantData.is_available ?? false}
                                          onChange={(e) => setEditVariantData({ 
                                            ...editVariantData, 
                                            is_available: e.target.checked 
                                          })}
                                          style={{ cursor: 'pointer' }}
                                        />
                                      ) : (
                                        <span style={{
                                          color: variant.is_available ? '#28a745' : '#dc3545',
                                          fontWeight: 'bold',
                                        }}>
                                          {variant.is_available ? '✓' : '✗'}
                                        </span>
                                      )}
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      {editingVariantId === variant.id ? (
                                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                          <button
                                            onClick={() => handleSaveVariantEdit(variant.id, product.id)}
                                            style={{
                                              padding: '4px 8px',
                                              background: '#28a745',
                                              color: 'white',
                                              border: 'none',
                                              borderRadius: '3px',
                                              cursor: 'pointer',
                                              fontSize: '11px',
                                            }}
                                          >
                                            Save
                                          </button>
                                          <button
                                            onClick={handleCancelVariantEdit}
                                            style={{
                                              padding: '4px 8px',
                                              background: '#6c757d',
                                              color: 'white',
                                              border: 'none',
                                              borderRadius: '3px',
                                              cursor: 'pointer',
                                              fontSize: '11px',
                                            }}
                                          >
                                            Cancel
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => handleEditVariantClick(variant)}
                                          style={{
                                            padding: '4px 8px',
                                            background: '#007bff',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '3px',
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          Edit
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                ))}

                                {/* Add New Variant Row */}
                                {addingVariantForProduct === product.id && (
                                  <tr style={{ background: '#e7f9ed' }}>
                                    <td style={{ padding: '10px', color: '#999' }}>Auto-generated</td>
                                    <td style={{ padding: '10px' }}>
                                      <select
                                        value={newVariantData.color || ''}
                                        onChange={(e) => setNewVariantData({ ...newVariantData, color: e.target.value })}
                                        style={{ width: '100%', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      >
                                        <option value="">No Color</option>
                                        {COLOR_OPTIONS.map(color => (
                                          <option key={color.value} value={color.value}>{color.label}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td style={{ padding: '10px' }}>
                                      <select
                                        value={newVariantData.size || ''}
                                        onChange={(e) => setNewVariantData({ ...newVariantData, size: e.target.value })}
                                        style={{ width: '100%', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      >
                                        <option value="">No Size</option>
                                        {SIZE_OPTIONS.map(size => (
                                          <option key={size.value} value={size.value}>{size.label}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>
                                      <input
                                        type="number"
                                        value={newVariantData.price_adjustment ?? 0}
                                        onChange={(e) => setNewVariantData({ 
                                          ...newVariantData, 
                                          price_adjustment: parseFloat(e.target.value) 
                                        })}
                                        step="0.01"
                                        style={{ width: '80px', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      />
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>
                                      <input
                                        type="number"
                                        value={newVariantData.stock_quantity ?? 10}
                                        onChange={(e) => setNewVariantData({ 
                                          ...newVariantData, 
                                          stock_quantity: parseInt(e.target.value) 
                                        })}
                                        min="0"
                                        style={{ width: '70px', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      />
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>—</td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      <input
                                        type="checkbox"
                                        checked={newVariantData.is_available ?? true}
                                        onChange={(e) => setNewVariantData({ 
                                          ...newVariantData, 
                                          is_available: e.target.checked 
                                        })}
                                        style={{ cursor: 'pointer' }}
                                      />
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                        <button
                                          onClick={() => handleSaveNewVariant(product.id)}
                                          style={{
                                            padding: '4px 8px',
                                            background: '#28a745',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '3px',
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          Add
                                        </button>
                                        <button
                                          onClick={handleCancelAddVariant}
                                          style={{
                                            padding: '4px 8px',
                                            background: '#6c757d',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '3px',
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          ) : (
                            <table style={{ 
                              width: '100%', 
                              borderCollapse: 'collapse',
                              background: 'white',
                              fontSize: '13px',
                            }}>
                              <thead>
                                <tr style={{ background: '#e9ecef', borderBottom: '1px solid #ddd' }}>
                                  <th style={{ padding: '10px', textAlign: 'left' }}>SKU</th>
                                  <th style={{ padding: '10px', textAlign: 'left' }}>Color</th>
                                  <th style={{ padding: '10px', textAlign: 'left' }}>Size</th>
                                  <th style={{ padding: '10px', textAlign: 'right' }}>Price Adj.</th>
                                  <th style={{ padding: '10px', textAlign: 'right' }}>Stock</th>
                                  <th style={{ padding: '10px', textAlign: 'center' }}>Status</th>
                                  <th style={{ padding: '10px', textAlign: 'center' }}>Available</th>
                                  <th style={{ padding: '10px', textAlign: 'center', width: '120px' }}>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {addingVariantForProduct !== product.id && (
                                  <tr>
                                    <td colSpan={8} style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
                                      No variants found. Click "Add Variant" above to create one.
                                    </td>
                                  </tr>
                                )}

                                {/* Add New Variant Row */}
                                {addingVariantForProduct === product.id && (
                                  <tr style={{ background: '#e7f9ed' }}>
                                    <td style={{ padding: '10px', color: '#999' }}>Auto-generated</td>
                                    <td style={{ padding: '10px' }}>
                                      <select
                                        value={newVariantData.color || ''}
                                        onChange={(e) => setNewVariantData({ ...newVariantData, color: e.target.value })}
                                        style={{ width: '100%', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      >
                                        <option value="">No Color</option>
                                        {COLOR_OPTIONS.map(color => (
                                          <option key={color.value} value={color.value}>{color.label}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td style={{ padding: '10px' }}>
                                      <select
                                        value={newVariantData.size || ''}
                                        onChange={(e) => setNewVariantData({ ...newVariantData, size: e.target.value })}
                                        style={{ width: '100%', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      >
                                        <option value="">No Size</option>
                                        {SIZE_OPTIONS.map(size => (
                                          <option key={size.value} value={size.value}>{size.label}</option>
                                        ))}
                                      </select>
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>
                                      <input
                                        type="number"
                                        value={newVariantData.price_adjustment ?? 0}
                                        onChange={(e) => setNewVariantData({ 
                                          ...newVariantData, 
                                          price_adjustment: parseFloat(e.target.value) 
                                        })}
                                        step="0.01"
                                        style={{ width: '80px', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      />
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'right' }}>
                                      <input
                                        type="number"
                                        value={newVariantData.stock_quantity ?? 10}
                                        onChange={(e) => setNewVariantData({ 
                                          ...newVariantData, 
                                          stock_quantity: parseInt(e.target.value) 
                                        })}
                                        min="0"
                                        style={{ width: '70px', padding: '4px', border: '1px solid #ddd', borderRadius: '4px' }}
                                      />
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>—</td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      <input
                                        type="checkbox"
                                        checked={newVariantData.is_available ?? true}
                                        onChange={(e) => setNewVariantData({ 
                                          ...newVariantData, 
                                          is_available: e.target.checked 
                                        })}
                                        style={{ cursor: 'pointer' }}
                                      />
                                    </td>
                                    <td style={{ padding: '10px', textAlign: 'center' }}>
                                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                                        <button
                                          onClick={() => handleSaveNewVariant(product.id)}
                                          style={{
                                            padding: '4px 8px',
                                            background: '#28a745',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '3px',
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          Add
                                        </button>
                                        <button
                                          onClick={handleCancelAddVariant}
                                          style={{
                                            padding: '4px 8px',
                                            background: '#6c757d',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '3px',
                                            cursor: 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ 
          marginTop: '30px', 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center',
          gap: '10px',
        }}>
          <button
            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
            style={{
              padding: '8px 16px',
              background: currentPage === 1 ? '#e9ecef' : '#007bff',
              color: currentPage === 1 ? '#6c757d' : 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
            }}
          >
            Previous
          </button>

          <span style={{ padding: '0 15px', color: '#666' }}>
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
            disabled={currentPage === totalPages}
            style={{
              padding: '8px 16px',
              background: currentPage === totalPages ? '#e9ecef' : '#007bff',
              color: currentPage === totalPages ? '#6c757d' : 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
            }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
};

export default AllProductsPage;
