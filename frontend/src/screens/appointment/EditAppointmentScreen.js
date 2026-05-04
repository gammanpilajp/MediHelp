import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Alert, TouchableOpacity, Platform, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import axiosInstance from '../../api/axiosInstance';
import CustomInput from '../../components/CustomInput';
import CustomButton from '../../components/CustomButton';
import LoadingSpinner from '../../components/LoadingSpinner';

const GENERATED_TIME_SLOTS = (startTimeStr, endTimeStr) => {
  const parseTimeToMinutes = (timeStr) => {
    const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    if (!match) return 0;
    let hours = parseInt(match[1]);
    const minutes = parseInt(match[2]);
    const ampm = match[3].toUpperCase();
    if (ampm === 'PM' && hours < 12) hours += 12;
    if (ampm === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  const minutesToTimeStr = (totalMinutes) => {
    let hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours || 12;
    const minsStr = minutes < 10 ? '0' + minutes : minutes;
    return `${hours}:${minsStr} ${ampm}`;
  };

  if (!startTimeStr || !endTimeStr) return [];

  const startMins = parseTimeToMinutes(startTimeStr);
  const endMins = parseTimeToMinutes(endTimeStr);
  const slots = [];

  for (let mins = startMins; mins <= endMins; mins += 30) {
    slots.push(minutesToTimeStr(mins));
  }

  return slots;
};

const EditAppointmentScreen = ({ route, navigation }) => {
  const { appointment } = route.params;
  const [selectedDoctor, setSelectedDoctor] = useState(appointment.doctorId);
  const [appointmentDate, setAppointmentDate] = useState(new Date(appointment.appointmentDate));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedTime, setSelectedTime] = useState(appointment.appointmentTime);
  const [reason, setReason] = useState(appointment.reason || '');
  const [loading, setLoading] = useState(false);
  const [fetchingDoctor, setFetchingDoctor] = useState(!appointment.doctorId?.availableTime);
  const [bookedSlots, setBookedSlots] = useState([]);
  const [fetchingSlots, setFetchingSlots] = useState(false);

  useEffect(() => {
    if (!appointment.doctorId?.availableTime) {
      fetchDoctorDetails();
    }
  }, []);

  useEffect(() => {
    if (selectedDoctor && appointmentDate) {
      fetchBookedSlots();
    }
  }, [selectedDoctor, appointmentDate]);

  const fetchBookedSlots = async () => {
    setFetchingSlots(true);
    try {
      const response = await axiosInstance.get('/appointments/booked-slots', {
        params: {
          doctorId: selectedDoctor._id || selectedDoctor,
          date: appointmentDate.toISOString(),
        },
      });
      // Filter out the current appointment's slot so it stays selectable
      const filteredSlots = response.data.filter(slot => {
        const isSameDate = new Date(appointment.appointmentDate).toDateString() === appointmentDate.toDateString();
        return !(isSameDate && slot === appointment.appointmentTime);
      });
      setBookedSlots(filteredSlots);
    } catch (error) {
      console.error('Error fetching booked slots:', error);
    } finally {
      setFetchingSlots(false);
    }
  };

  const fetchDoctorDetails = async () => {
    try {
      const response = await axiosInstance.get(`/doctors/${appointment.doctorId?._id || appointment.doctorId}`);
      setSelectedDoctor(response.data);
    } catch (error) {
      console.error('Error fetching doctor details:', error);
    } finally {
      setFetchingDoctor(false);
    }
  };

  const formatDate = (date) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'];
    return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
  };

  const getDayName = (date) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return days[date.getDay()];
  };

  const isDayAvailable = () => {
    if (!selectedDoctor?.availableDays || selectedDoctor.availableDays.length === 0) return true;
    return selectedDoctor.availableDays.includes(getDayName(appointmentDate));
  };

  const onDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (selectedDate) {
      setAppointmentDate(selectedDate);
      setSelectedTime(''); // Reset time when date changes
    }
  };

  const handleSubmit = async () => {
    if (!isDayAvailable()) {
      Alert.alert('Error', `Dr. ${selectedDoctor.name} is not available on ${getDayName(appointmentDate)}s.`);
      return;
    }
    if (!selectedTime) {
      Alert.alert('Error', 'Please select a time slot');
      return;
    }

    setLoading(true);
    try {
      await axiosInstance.put(`/appointments/${appointment._id}`, {
        appointmentDate: appointmentDate.toISOString(),
        appointmentTime: selectedTime,
        reason: reason.trim(),
      });
      
      Alert.alert('Success', 'Appointment updated successfully', [
        { text: 'OK', onPress: () => navigation.goBack() }
      ]);
    } catch (error) {
      console.error('Update appointment error:', error);
      Alert.alert('Error', error.response?.data?.message || 'Failed to update appointment');
    } finally {
      setLoading(false);
    }
  };

  const getFilteredTimeSlots = () => {
    if (!selectedDoctor?.availableTime || !selectedDoctor.availableTime.includes('-')) {
      return [];
    }
    const [startStr, endStr] = selectedDoctor.availableTime.split('-').map(s => s.trim());
    return GENERATED_TIME_SLOTS(startStr, endStr);
  };

  const filteredTimeSlots = getFilteredTimeSlots();

  if (loading || fetchingDoctor) return <LoadingSpinner message="Fetching details..." />;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Edit Appointment</Text>
          <Text style={styles.headerSubtitle}>Change your appointment details</Text>
        </View>

        {/* Selected Doctor Info (Read Only) */}
        <View style={styles.selectedDoctorCard}>
          <Ionicons name="person-circle" size={40} color="#4F46E5" />
          <View style={styles.selectedDoctorInfo}>
            <Text style={styles.selectedDoctorName}>Dr. {selectedDoctor.name}</Text>
            <Text style={styles.selectedDoctorSpec}>{selectedDoctor.specialization}</Text>
          </View>
        </View>

        {/* Date Picker */}
        <View style={styles.section}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={styles.sectionTitle}>Select Date</Text>
            {!isDayAvailable() && (
              <Text style={{ color: '#EF4444', fontSize: 12, fontWeight: '600' }}>Not available</Text>
            )}
          </View>
          <TouchableOpacity style={[styles.dateButton, !isDayAvailable() && { borderColor: '#EF4444' }]} onPress={() => setShowDatePicker(!showDatePicker)}>
            <Ionicons name="calendar-outline" size={20} color={isDayAvailable() ? "#4F46E5" : "#EF4444"} />
            <Text style={[styles.dateButtonText, !isDayAvailable() && { color: '#EF4444' }]}>
              {formatDate(appointmentDate)}
            </Text>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={appointmentDate}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={onDateChange}
              minimumDate={new Date()}
            />
          )}
        </View>

        {/* Time Slots */}
        <View style={styles.section}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={styles.sectionTitle}>Select Time</Text>
            {fetchingSlots && <ActivityIndicator size="small" color="#4F46E5" />}
          </View>
          {filteredTimeSlots.length > 0 ? (
            <View style={styles.timeGrid}>
              {filteredTimeSlots.map((time) => {
                const isBooked = bookedSlots.includes(time);
                return (
                  <TouchableOpacity
                    key={time}
                    style={[
                      styles.timeSlot,
                      selectedTime === time && styles.timeSlotActive,
                      isBooked && styles.timeSlotBooked
                    ]}
                    onPress={() => !isBooked && setSelectedTime(time)}
                    disabled={isBooked}
                  >
                    <Text style={[
                      styles.timeSlotText,
                      selectedTime === time && styles.timeSlotTextActive,
                      isBooked && styles.timeSlotTextBooked
                    ]}>
                      {time}
                    </Text>
                    {isBooked && <Text style={styles.bookedLabel}>Booked</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptySlots}>
              <Ionicons name="alert-circle-outline" size={24} color="#9CA3AF" />
              <Text style={styles.emptySlotsText}>No slots available for this doctor's hours.</Text>
            </View>
          )}
        </View>

        {/* Reason */}
        <View style={styles.section}>
          <CustomInput
            label="Reason for Visit"
            value={reason}
            onChangeText={setReason}
            placeholder="Describe your symptoms or reason"
            multiline={true}
            numberOfLines={3}
            icon="document-text-outline"
          />
        </View>

        <View style={styles.actions}>
          <CustomButton title="Update Appointment" onPress={handleSubmit} loading={loading} />
          <TouchableOpacity 
            style={styles.cancelBtn} 
            onPress={() => navigation.goBack()}
          >
            <Text style={styles.cancelBtnText}>Discard Changes</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  scrollContent: { padding: 16, paddingBottom: 30 },
  header: { marginBottom: 20 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#1F2937' },
  headerSubtitle: { fontSize: 14, color: '#6B7280', marginTop: 4 },
  section: {
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16,
    marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 4, elevation: 2,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#1F2937', marginBottom: 12 },
  selectedDoctorCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    borderRadius: 16, padding: 16, marginBottom: 12, gap: 12,
  },
  selectedDoctorInfo: { flex: 1 },
  selectedDoctorName: { fontSize: 16, fontWeight: '700', color: '#1F2937' },
  selectedDoctorSpec: { fontSize: 13, color: '#6B7280', marginTop: 1 },
  dateButton: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16,
    borderRadius: 12, borderWidth: 1.5, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB', gap: 10,
  },
  dateButtonText: { fontSize: 15, color: '#374151', fontWeight: '500' },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  timeSlot: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10,
    borderWidth: 1.5, borderColor: '#E5E7EB', backgroundColor: '#F9FAFB',
  },
  timeSlotActive: { borderColor: '#4F46E5', backgroundColor: '#EEF2FF' },
  timeSlotBooked: { borderColor: '#E5E7EB', backgroundColor: '#F3F4F6', opacity: 0.7 },
  timeSlotText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  timeSlotTextActive: { color: '#4F46E5' },
  timeSlotTextBooked: { color: '#9CA3AF' },
  bookedLabel: { fontSize: 8, color: '#EF4444', fontWeight: '700', marginTop: 2, textTransform: 'uppercase' },
  emptySlots: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  emptySlotsText: { fontSize: 14, color: '#9CA3AF', textAlign: 'center' },
  actions: { marginTop: 10, gap: 10 },
  cancelBtn: { alignItems: 'center', paddingVertical: 12 },
  cancelBtnText: { color: '#6B7280', fontWeight: '600', fontSize: 14 },
});

export default EditAppointmentScreen;
