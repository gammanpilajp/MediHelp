import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, ScrollView, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import axiosInstance from '../../api/axiosInstance';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from '../../components/LoadingSpinner';

const statusColors = {
  Unpaid: { bg: '#FEE2E2', text: '#DC2626' },
  Paid: { bg: '#D1FAE5', text: '#059669' },
};

const PaymentListScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('All');

  const fetchPayments = async () => {
    try {
      let endpoint = '';
      const statusQuery = filter !== 'All' ? `?status=${filter}` : '';
      
      if (user?.role === 'admin') {
        endpoint = `/payments${statusQuery}`;
      } else if (user?.role === 'doctor') {
        try {
          const profileRes = await axiosInstance.get('/doctors/me');
          if (profileRes.data && profileRes.data._id) {
            endpoint = `/payments/doctor/${profileRes.data._id}${statusQuery}`;
          } else {
            setPayments([]);
            setLoading(false);
            return;
          }
        } catch (err) {
          console.error('Error fetching doctor profile:', err);
          setPayments([]);
          setLoading(false);
          return;
        }
      } else {
        endpoint = `/payments/patient/${user._id}${statusQuery}`;
      }

      const response = await axiosInstance.get(endpoint);
      setPayments(response.data);
    } catch (error) {
      console.error('Error fetching payments:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchPayments();
    }, [filter])
  );

  const renderPayment = ({ item }) => {
    const colors = statusColors[item.status] || statusColors.Unpaid;
    const isPatient = user?.role === 'patient';
    const isDoctor = user?.role === 'doctor';
    
    const patientName = item.patientId?.name || 'Unknown Patient';
    const doctorName = `Dr. ${item.doctorId?.name || 'Unknown'}`;
    const displayName = isPatient ? doctorName : (user?.role === 'admin' ? `${patientName} -> ${doctorName}` : patientName);

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => navigation.navigate('PaymentDetail', { payment: item })}
        activeOpacity={0.7}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardLeft}>
            <View style={styles.iconBox}>
              {item.doctorId?.profileImage ? (
                <Image source={{ uri: item.doctorId.profileImage }} style={styles.avatarImg} />
              ) : (
                <Ionicons name="cash-outline" size={22} color="#4F46E5" />
              )}
            </View>
            <View>
              <Text style={styles.name}>{displayName}</Text>
              <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString()} at {item.appointmentId?.appointmentTime || ''}</Text>
            </View>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: colors.bg }]}>
            <Text style={[styles.statusText, { color: colors.text }]}>{item.status}</Text>
          </View>
        </View>
        
        <View style={styles.cardFooter}>
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>Fee:</Text>
            <Text style={styles.amountValue}>Rs. {item.consultationFee}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.infoLabelSmall}>Method</Text>
            <View style={styles.methodBadge}>
              <Ionicons 
                name={item.paymentMethod === 'Card' ? "card-outline" : (item.paymentMethod === 'Cash' ? "cash-outline" : "help-circle-outline")} 
                size={12} 
                color="#6B7280" 
              />
              <Text style={styles.methodText}>{item.paymentMethod || 'Not Selected'}</Text>
            </View>
          </View>
        </View>

        {isPatient && item.status === 'Unpaid' && (
          <TouchableOpacity 
            style={styles.payBtn}
            onPress={() => navigation.navigate('PaymentScreen', { 
              appointmentId: item.appointmentId?._id,
              paymentId: item._id,
              doctorId: item.doctorId?._id,
              doctorName: item.doctorId?.name,
              doctorPhoto: item.doctorId?.profileImage,
              appointmentDate: item.appointmentId?.appointmentDate,
              appointmentTime: item.appointmentId?.appointmentTime,
              consultationFee: item.consultationFee
            })}
          >
            <Text style={styles.payBtnText}>Pay Now</Text>
          </TouchableOpacity>
        )}

        {isDoctor && item.paymentMethod === 'Cash' && item.status === 'Unpaid' && (
          <TouchableOpacity 
            style={styles.markPaidBtn}
            onPress={async () => {
              try {
                await axiosInstance.put(`/payments/${item._id}/mark-paid`);
                fetchPayments();
              } catch (err) {
                console.error(err);
              }
            }}
          >
            <Text style={styles.markPaidBtnText}>Mark as Paid</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  };

  if (loading) return <LoadingSpinner message="Loading payments..." />;

  const filterOptions = ['All', 'Paid', 'Unpaid'];

  const totalRevenue = payments.filter(p => p.status === 'Paid').reduce((sum, p) => sum + p.totalAmount, 0);
  const unpaidCount = payments.filter(p => p.status === 'Unpaid').length;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <View style={styles.headerContainer}>
        {(user?.role === 'admin' || user?.role === 'doctor') && (
          <View style={styles.statsRow}>
            <View style={[styles.statCard, { backgroundColor: '#EEF2FF' }]}>
              <Text style={styles.statLabel}>{user?.role === 'admin' ? 'Total Revenue' : 'Total Earnings'}</Text>
              <Text style={[styles.statValue, { color: '#4F46E5' }]}>Rs. {totalRevenue}</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#FEF2F2' }]}>
              <Text style={styles.statLabel}>Unpaid Count</Text>
              <Text style={[styles.statValue, { color: '#EF4444' }]}>{unpaidCount}</Text>
            </View>
          </View>
        )}
        
        <View style={styles.filterContainer}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {filterOptions.map(f => (
              <TouchableOpacity 
                key={f} 
                style={[styles.filterChip, filter === f && styles.filterChipActive]}
                onPress={() => setFilter(f)}
              >
                <Text style={[styles.filterChipText, filter === f && styles.filterChipTextActive]}>{f}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
      
      <FlatList
        data={payments}
        keyExtractor={(item) => item._id}
        renderItem={renderPayment}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchPayments(); }} colors={['#4F46E5']} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="receipt-outline" size={60} color="#D1D5DB" />
            <Text style={styles.emptyText}>No payments found</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  listContent: { padding: 16 },
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 3,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  iconBox: {
    width: 44, height: 44, borderRadius: 12, backgroundColor: '#EEF2FF',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  name: { fontSize: 15, fontWeight: '700', color: '#1F2937' },
  date: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 11, fontWeight: '700' },
  cardFooter: {
    marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3F4F6',
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amountLabel: { fontSize: 13, color: '#6B7280' },
  amountValue: { fontSize: 15, fontWeight: '800', color: '#4F46E5' },
  methodBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F9FAFB', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  methodText: { fontSize: 11, color: '#6B7280', fontWeight: '600' },
  headerContainer: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  statsRow: { flexDirection: 'row', padding: 16, gap: 12 },
  statCard: { flex: 1, padding: 16, borderRadius: 16, justifyContent: 'center' },
  statLabel: { fontSize: 12, color: '#6B7280', fontWeight: '600', marginBottom: 4 },
  statValue: { fontSize: 18, fontWeight: '800' },
  filterContainer: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  filterChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#F3F4F6', borderWidth: 1, borderColor: '#E5E7EB' },
  filterChipActive: { backgroundColor: '#EEF2FF', borderColor: '#4F46E5' },
  filterChipText: { color: '#6B7280', fontWeight: '600', fontSize: 13 },
  filterChipTextActive: { color: '#4F46E5' },
  emptyContainer: { alignItems: 'center', paddingTop: 100 },
  emptyText: { fontSize: 16, color: '#9CA3AF', marginTop: 12, fontWeight: '600' },
  infoLabelSmall: { fontSize: 10, color: '#9CA3AF', fontWeight: '700', textTransform: 'uppercase', marginBottom: 2 },
  markPaidBtn: {
    marginTop: 12, backgroundColor: '#10B981', paddingVertical: 8, borderRadius: 8, alignItems: 'center'
  },
  markPaidBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  payBtn: {
    marginTop: 12, backgroundColor: '#4F46E5', paddingVertical: 8, borderRadius: 8, alignItems: 'center'
  },
  payBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  avatarImg: { width: 44, height: 44 },
});

export default PaymentListScreen;
