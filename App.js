import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  Image,
  ScrollView, 
  TextInput, 
  TouchableOpacity, 
  FlatList, 
  Modal, 
  Alert,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Dimensions
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const { width, height } = Dimensions.get('window');
const logoImage = require('./assets/espro-logo.png');

// Este bloco diz ao telemóvel como as notificações devem aparecer.
// Configuração das notificações
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const App = () => {
  // Aqui ficam os dados principais do aluno.
  const [userProfile, setUserProfile] = useState({
    name: '',
    school: '',
    academicYear: '',
    course: ''
  });

  const [profileSaved, setProfileSaved] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Cada lista abaixo alimenta uma parte da agenda.
  const [events, setEvents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [notes, setNotes] = useState([]);
  const [schedule, setSchedule] = useState([]);
  const [grades, setGrades] = useState([]);
  const [goals, setGoals] = useState([]);
  
  // Estes estados controlam a navegação e os formulários.
  const [activeTab, setActiveTab] = useState('home');
  const [showModal, setShowModal] = useState(false);
  const [modalType, setModalType] = useState('');
  const [formData, setFormData] = useState({});
  const [selectedDay, setSelectedDay] = useState('Segunda');

  // Estes valores fazem a calculadora funcionar sem misturar com as notas guardadas.
  const [calculatorVisible, setCalculatorVisible] = useState(false);
  const [calculatorData, setCalculatorData] = useState({
    subject: '',
    grades: ['', '', '', ''],
    weights: ['1', '1', '1', '1'],
    average: 0,
    status: ''
  });

  // Esta flag mostra a tela inicial por alguns segundos.
  const [showSplash, setShowSplash] = useState(true);

  // O ano lectivo muda em setembro.
  // Exemplo: em abril de 2026 o ano actual ainda e 2025/2026.
  const getCurrentAcademicYearStart = () => {
    const today = new Date();
    return today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1;
  };

  // Esta função devolve o ano lectivo actual já no formato completo.
  const getCurrentAcademicYearLabel = () => {
    const startYear = getCurrentAcademicYearStart();
    return `${startYear}/${startYear + 1}`;
  };

  // Aqui deixamos o texto pronto para aparecer no campo.
  // Se a pessoa digitar apenas números, a barra entra sozinha.
  const formatAcademicYearInput = (value = '') => {
    const digits = value.replace(/\D/g, '').slice(0, 8);

    if (digits.length <= 4) {
      return digits;
    }

    return `${digits.slice(0, 4)}/${digits.slice(4)}`;
  };

  // Esta função transforma valores antigos como "2025" em "2025/2026".
  const normalizeAcademicYearValue = (value = '') => {
    const digits = value.replace(/\D/g, '').slice(0, 8);

    if (digits.length === 4) {
      const startYear = parseInt(digits, 10);
      return `${startYear}/${startYear + 1}`;
    }

    if (digits.length === 8) {
      return `${digits.slice(0, 4)}/${digits.slice(4)}`;
    }

    return formatAcademicYearInput(value);
  };

  // Aqui validamos o formato e também bloqueamos anos lectivos já passados.
  const validateAcademicYear = (value = '') => {
    const digits = value.replace(/\D/g, '').slice(0, 8);

    if (!digits) {
      return 'Digite o ano lectivo.';
    }

    if (digits.length !== 4 && digits.length !== 8) {
      return 'Use o formato 2025/2026.';
    }

    const normalizedAcademicYear = normalizeAcademicYearValue(value);
    const [startYear, endYear] = normalizedAcademicYear.split('/').map(Number);

    if (!startYear || !endYear) {
      return 'Use o formato 2025/2026.';
    }

    if (endYear !== startYear + 1) {
      return 'O segundo ano tem de ser o ano seguinte.';
    }

    const currentAcademicYearStart = getCurrentAcademicYearStart();
    if (startYear < currentAcademicYearStart) {
      return `Escolha ${getCurrentAcademicYearLabel()} ou um ano mais recente.`;
    }

    return '';
  };

  // Este handler limpa o que a pessoa escreve e mantém o formato legível.
  const handleAcademicYearChange = (text) => {
    const formattedAcademicYear = formatAcademicYearInput(text);
    setUserProfile((currentProfile) => ({
      ...currentProfile,
      academicYear: formattedAcademicYear,
    }));
  };

  // Quando a pessoa sai do campo, tentamos completar o formato final.
  const handleAcademicYearBlur = () => {
    const normalizedAcademicYear = normalizeAcademicYearValue(userProfile.academicYear);

    setUserProfile((currentProfile) => {
      if (currentProfile.academicYear === normalizedAcademicYear) {
        return currentProfile;
      }

      return {
        ...currentProfile,
        academicYear: normalizedAcademicYear,
      };
    });
  };

  const currentAcademicYearLabel = getCurrentAcademicYearLabel();
  const academicYearError = validateAcademicYear(userProfile.academicYear);
  const shouldShowAcademicYearError = userProfile.academicYear.trim().length > 0 && !!academicYearError;
  const isProfileFormValid =
    !!userProfile.name.trim() &&
    !!userProfile.school.trim() &&
    !!userProfile.academicYear.trim() &&
    !academicYearError;

  // Aqui preparamos a app logo no arranque.
  useEffect(() => {
    setupNotifications();
    loadAllData();
    
    // O splash some sozinho depois de pouco tempo.
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 2500);
    
    return () => clearTimeout(timer);
  }, []);

  // Esta função pede permissão e cria o canal das notificações no Android.
  const setupNotifications = async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('esprobook-reminders', {
        name: 'Lembretes EsproBook',
        importance: Notifications.AndroidImportance.HIGH,
        sound: 'default',
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#374151',
      });
    }
    
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') {
      console.log('Permissão de notificação não concedida');
    }
  };

  // Este helper cria um lembrete para eventos e tarefas.
  const scheduleNotification = async (title, body, date, identifier) => {
    try {
      const triggerDate = new Date(date);
      triggerDate.setHours(9, 0, 0); // Notificar às 9h do dia
      
      // Se a data já passou, não agendar
      if (triggerDate < new Date()) {
        return;
      }
      
      await Notifications.scheduleNotificationAsync({
        content: {
          title: title,
          body: body,
          data: { identifier },
          sound: 'default',
          priority: 'high',
        },
        trigger: {
          date: triggerDate,
        },
        identifier: identifier || Date.now().toString(),
      });
    } catch (error) {
      console.error('Erro ao agendar notificação:', error);
    }
  };

  // Aqui apagamos um lembrete já marcado.
  const cancelNotification = async (identifier) => {
    try {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    } catch (error) {
      console.error('Erro ao cancelar notificação:', error);
    }
  };

  // Esta função traz do telemóvel tudo o que já foi guardado.
  const loadAllData = async () => {
    try {
      setIsLoading(true);
      
      // Primeiro tentamos carregar o perfil do aluno.
      const savedProfile = await AsyncStorage.getItem('esprobook_profile');
      if (savedProfile) {
        const profile = JSON.parse(savedProfile);
        // Aqui limpamos o perfil para garantir que o ano lectivo fica no formato certo.
        const normalizedProfile = {
          ...profile,
          academicYear: normalizeAcademicYearValue(profile.academicYear || ''),
        };
        // O perfil só conta como pronto se tiver nome, escola e ano lectivo válido.
        const hasRequiredProfileData = !!normalizedProfile.name?.trim() && !!normalizedProfile.school?.trim();
        const hasValidAcademicYear = !validateAcademicYear(normalizedProfile.academicYear);

        setUserProfile(normalizedProfile);
        setProfileSaved(hasRequiredProfileData && hasValidAcademicYear);
      }

      // Este helper evita repetir o mesmo código para cada lista.
      const loadData = async (key) => {
        const data = await AsyncStorage.getItem(`esprobook_${key}`);
        return data ? JSON.parse(data) : [];
      };

      // Depois carregamos cada lista da agenda.
      setEvents(await loadData('events'));
      setTasks(await loadData('tasks'));
      setNotes(await loadData('notes'));
      setSchedule(await loadData('schedule'));
      setGrades(await loadData('grades'));
      setGoals(await loadData('goals'));
      
    } catch (error) {
      console.error('Erro ao carregar dados:', error);
      Alert.alert('Erro', 'Não foi possível carregar seus dados');
    } finally {
      setIsLoading(false);
    }
  };

  // Sempre que o perfil muda, guardamos a versão mais recente.
  useEffect(() => {
    if (profileSaved) {
      AsyncStorage.setItem('esprobook_profile', JSON.stringify(userProfile));
    }
  }, [userProfile, profileSaved]);

  // Cada bloco abaixo grava a lista certa sem mexer nas outras listas.
  useEffect(() => {
    AsyncStorage.setItem('esprobook_events', JSON.stringify(events));
  }, [events]);

  useEffect(() => {
    AsyncStorage.setItem('esprobook_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    AsyncStorage.setItem('esprobook_notes', JSON.stringify(notes));
  }, [notes]);

  useEffect(() => {
    AsyncStorage.setItem('esprobook_schedule', JSON.stringify(schedule));
  }, [schedule]);

  useEffect(() => {
    AsyncStorage.setItem('esprobook_grades', JSON.stringify(grades));
  }, [grades]);

  useEffect(() => {
    AsyncStorage.setItem('esprobook_goals', JSON.stringify(goals));
  }, [goals]);

  // Esta função devolve a data no formato que a tela precisa.
  const formatDate = (date, formatStr = 'yyyy-MM-dd') => {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    
    if (formatStr === 'yyyy-MM-dd') return `${year}-${month}-${day}`;
    if (formatStr === 'dd/MM/yyyy') return `${day}/${month}/${year}`;
    if (formatStr === 'dd/MM') return `${day}/${month}`;
    return `${day}/${month}/${year}`;
  };

  // Aqui calculamos a média da calculadora rápida.
  const calculateAverage = () => {
    let total = 0;
    let totalWeight = 0;
    let validGrades = 0;
    
    // Passamos por cada nota para somar valores e pesos.
    calculatorData.grades.forEach((grade, index) => {
      if (grade && !isNaN(parseFloat(grade))) {
        const weight = calculatorData.weights[index] ? parseFloat(calculatorData.weights[index]) : 1;
        total += parseFloat(grade) * weight;
        totalWeight += weight;
        validGrades++;
      }
    });
    
    // Se a pessoa ainda não digitou notas válidas, limpamos o resultado.
    if (validGrades === 0) {
      setCalculatorData({...calculatorData, average: 0, status: ''});
      return;
    }
    
    // Aqui sai a média final com duas casas decimais.
    const average = totalWeight > 0 ? total / totalWeight : 0;
    const finalAverage = parseFloat(average.toFixed(2));
    
    // Esta parte transforma o número da média numa mensagem simples.
    let status = '';
    if (finalAverage >= 9.5) status = 'Excelente';
    else if (finalAverage >= 8) status = 'Muito bom';
    else if (finalAverage >= 6) status = 'Aprovado';
    else if (finalAverage >= 4) status = 'Recuperação';
    else status = 'Reprovado';
    
    setCalculatorData({
      ...calculatorData, 
      average: finalAverage,
      status: status
    });
  };

  // Esta função monta o resumo das notas por matéria.
  const calculateSubjectAverages = () => {
    const subjects = {};
    
    // Primeiro juntamos todas as notas da mesma matéria.
    grades.forEach(grade => {
      if (!subjects[grade.subject]) {
        subjects[grade.subject] = { 
          total: 0, 
          count: 0, 
          weightedTotal: 0, 
          totalWeight: 0,
          grades: []
        };
      }
      
      const weight = parseFloat(grade.weight) || 1;
      const gradeValue = parseFloat(grade.grade) || 0;
      
      // Aqui vamos acumulando os números que serão usados na média.
      subjects[grade.subject].total += gradeValue;
      subjects[grade.subject].count += 1;
      subjects[grade.subject].weightedTotal += gradeValue * weight;
      subjects[grade.subject].totalWeight += weight;
      subjects[grade.subject].grades.push({
        grade: gradeValue,
        weight: weight,
        date: grade.date
      });
    });
    
    // No fim transformamos o objecto numa lista pronta para mostrar na tela.
    return Object.keys(subjects).map(subject => {
      const subj = subjects[subject];
      const average = subj.totalWeight > 0 
        ? subj.weightedTotal / subj.totalWeight
        : subj.total / subj.count;
      
      return {
        subject,
        average: average,
        count: subj.count,
        status: average >= 6 ? 'Aprovado' : 'Reprovado',
        color: average >= 6 ? '#4CAF50' : '#f44336'
      };
    }).sort((a, b) => b.average - a.average);
  };

  // Este pequeno componente desenha o logótipo sempre do mesmo jeito.
  const Logo = ({ size = 120 }) => (
    <View style={styles.logoContainer}>
      <View style={[styles.logoFrame, { width: size, height: size }]}>
        <Image
          source={logoImage}
          style={[styles.logoImage, { width: size * 1.72, height: size * 1.72 }]}
          resizeMode="contain"
        />
      </View>
    </View>
  );

  // Esta é a tela que aparece logo ao abrir a app.
  const renderSplash = () => (
    <View style={styles.splashContainer}>
      <Logo size={150} />
      <Text style={styles.splashTitle}>EsproBook</Text>
      <Text style={styles.splashSubtitle}>Sua agenda escolar inteligente</Text>
      <View style={styles.splashLoader}>
        <View style={styles.splashDot} />
        <View style={[styles.splashDot, { marginHorizontal: 8 }]} />
        <View style={styles.splashDot} />
      </View>
    </View>
  );

  // Nesta tela a pessoa preenche os dados básicos antes de entrar na agenda.
  const renderProfile = () => (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.profileHeader}>
        <Logo size={100} />
        <Text style={styles.welcomeTitle}>Bem-vindo ao EsproBook!</Text>
        <Text style={styles.welcomeSubtitle}>Configure seu perfil para começar</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Informações do Aluno</Text>
        
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Nome Completo *</Text>
          <TextInput
            style={styles.input}
            value={userProfile.name}
            onChangeText={(text) => setUserProfile({...userProfile, name: text})}
            placeholder="Digite seu nome"
            placeholderTextColor="#999"
            autoFocus={true}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Escola/Instituição *</Text>
          <TextInput
            style={styles.input}
            value={userProfile.school}
            onChangeText={(text) => setUserProfile({...userProfile, school: text})}
            placeholder="Nome da sua escola"
            placeholderTextColor="#999"
          />
        </View>

        <View style={styles.row}>
          <View style={[styles.inputGroup, { flex: 1, marginRight: 10 }]}>
            <Text style={styles.inputLabel}>Ano Lectivo *</Text>
            <TextInput
              style={[styles.input, shouldShowAcademicYearError && styles.inputError]}
              value={userProfile.academicYear}
              onChangeText={handleAcademicYearChange}
              onBlur={handleAcademicYearBlur}
              placeholder={currentAcademicYearLabel}
              placeholderTextColor="#999"
              keyboardType="numeric"
              maxLength={9}
            />
            <Text style={shouldShowAcademicYearError ? styles.inputErrorText : styles.inputHintText}>
              {shouldShowAcademicYearError
                ? academicYearError
                : `Digite 2025 ou 2025/2026. Hoje o ano lectivo actual é ${currentAcademicYearLabel}.`}
            </Text>
          </View>
          
          <View style={[styles.inputGroup, { flex: 1 }]}>
            <Text style={styles.inputLabel}>Curso/Turma</Text>
            <TextInput
              style={styles.input}
              value={userProfile.course}
              onChangeText={(text) => setUserProfile({...userProfile, course: text})}
              placeholder="Ex: 3º Ano A"
              placeholderTextColor="#999"
            />
          </View>
        </View>

        <TouchableOpacity 
          style={[
            styles.primaryButton, 
            !isProfileFormValid && styles.buttonDisabled
          ]}
          onPress={() => {
            const normalizedAcademicYear = normalizeAcademicYearValue(userProfile.academicYear);

            if (!userProfile.name.trim() || !userProfile.school.trim() || !userProfile.academicYear.trim()) {
              Alert.alert('Atenção', 'Preencha todos os campos obrigatórios (*)');
              return;
            }

            if (academicYearError) {
              Alert.alert('Atenção', academicYearError);
              return;
            }

            // Antes de guardar, deixamos tudo limpo e no formato final.
            setUserProfile((currentProfile) => ({
              ...currentProfile,
              name: currentProfile.name.trim(),
              school: currentProfile.school.trim(),
              course: currentProfile.course.trim(),
              academicYear: normalizedAcademicYear,
            }));

            setProfileSaved(true);
            setActiveTab('home');
            Alert.alert('Perfil salvo', 'Seus dados estão seguros no EsproBook.');
          }}
          disabled={!isProfileFormValid}
        >
          <Text style={styles.primaryButtonText}>Começar a Usar</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Funcionalidades do EsproBook</Text>
        <View style={styles.featuresGrid}>
          {[
            { icon: 'calendar-month-outline', text: 'Calendário de Eventos' },
            { icon: 'check-circle-outline', text: 'Lista de Tarefas' },
            { icon: 'clock-outline', text: 'Horário de Aulas' },
            { icon: 'notebook-outline', text: 'Anotações' },
            { icon: 'chart-line', text: 'Controle de Notas' },
            { icon: 'bell-outline', text: 'Notificações' },
            { icon: 'calculator-variant-outline', text: 'Calculadora de Média' },
            { icon: 'target', text: 'Metas e Objetivos' },
          ].map((feature, index) => (
            <View key={index} style={styles.featureItem}>
              <MaterialCommunityIcons name={feature.icon} size={20} color="#4B5563" style={styles.featureIcon} />
              <Text style={styles.featureText}>{feature.text}</Text>
            </View>
          ))}
        </View>
      </View>
      
      <View style={{ height: 100 }} />
    </ScrollView>
  );

  // A home mostra um resumo rápido do que é mais importante.
  const renderHome = () => {
    // Estas contas preparam os resumos que aparecem logo no início.
    const pendingTasks = tasks.filter(t => !t.completed);
    const upcomingEvents = events
      .filter(e => new Date(e.date) >= new Date().setHours(0,0,0,0))
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 3);
    
    const subjectAverages = calculateSubjectAverages();
    const overallAverage = subjectAverages.length > 0 
      ? (subjectAverages.reduce((acc, s) => acc + s.average, 0) / subjectAverages.length).toFixed(2)
      : 0;
    const profileSummary = userProfile.course
      ? `${userProfile.academicYear} • ${userProfile.course}`
      : userProfile.academicYear;

    return (
      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.homeHeader}>
          <View style={styles.homeHeaderTop}>
            <View>
              <Text style={styles.greeting}>Olá, {userProfile.name.split(' ')[0]}!</Text>
              <Text style={styles.schoolInfo}>{userProfile.school}</Text>
              <Text style={styles.yearInfo}>{profileSummary}</Text>
            </View>
            <TouchableOpacity 
              style={styles.editProfileBtn}
              onPress={() => setProfileSaved(false)}
            >
              <MaterialCommunityIcons name="account-edit-outline" size={20} color="#374151" style={styles.editProfileText} />
            </TouchableOpacity>
          </View>
          
          {subjectAverages.length > 0 && (
            <View style={styles.overallAverageCard}>
              <Text style={styles.overallAverageLabel}>Média Geral</Text>
              <Text style={[
                styles.overallAverageValue,
                { color: overallAverage >= 6 ? '#4CAF50' : '#f44336' }
              ]}>
                {overallAverage}
              </Text>
              <Text style={styles.overallAverageStatus}>
                {overallAverage >= 6 ? 'Aprovado' : 'Recuperação'}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.quickActions}>
          {/* Cada botão leva a pessoa para uma área importante da app. */}
          {[
            { id: 'calendar', icon: 'calendar-month-outline', label: 'Eventos', count: events.length },
            { id: 'tasks', icon: 'check-circle-outline', label: 'Tarefas', count: pendingTasks.length },
            { id: 'schedule', icon: 'clock-outline', label: 'Horário', count: schedule.length },
            { id: 'calculator', icon: 'calculator-variant-outline', label: 'Média', action: () => setCalculatorVisible(true) },
          ].map((action) => (
            <TouchableOpacity 
              key={action.id}
              style={styles.quickAction}
              onPress={action.action || (() => setActiveTab(action.id))}
            >
              <View style={styles.quickActionIconBg}>
                <MaterialCommunityIcons name={action.icon} size={30} color="#374151" style={styles.quickActionIcon} />
              </View>
              <Text style={styles.quickActionLabel}>{action.label}</Text>
              {action.count !== undefined && action.count > 0 && (
                <View style={styles.quickActionBadge}>
                  <Text style={styles.quickActionBadgeText}>{action.count}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>

        {pendingTasks.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Tarefas Pendentes</Text>
              <TouchableOpacity onPress={() => setActiveTab('tasks')}>
                <Text style={styles.seeAll}>Ver todas</Text>
              </TouchableOpacity>
            </View>
            {/* Aqui mostramos só as 3 próximas tarefas para não encher a home. */}
            {pendingTasks.slice(0, 3).map((task, index) => (
              <TouchableOpacity 
                key={index} 
                style={styles.taskPreview}
                onPress={() => {
                  // Ao tocar na tarefa, ela muda entre concluída e pendente.
                  const newTasks = [...tasks];
                  const taskIndex = tasks.findIndex(t => t === task);
                  newTasks[taskIndex].completed = !newTasks[taskIndex].completed;
                  setTasks(newTasks);
                }}
              >
                <MaterialCommunityIcons name="checkbox-blank-circle-outline" size={22} color="#374151" style={styles.taskPreviewCheck} />
                <View style={styles.taskPreviewContent}>
                  <Text style={styles.taskPreviewTitle} numberOfLines={1}>{task.title}</Text>
                  <Text style={styles.taskPreviewDate}>
                    {formatDate(task.date, 'dd/MM')} {task.priority === 'high' && '(Alta)'}
                  </Text>
                </View>
                {task.notification && <MaterialCommunityIcons name="bell-ring-outline" size={16} color="#374151" style={styles.notificationIcon} />}
              </TouchableOpacity>
            ))}
          </View>
        )}

        {upcomingEvents.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Próximos Eventos</Text>
              <TouchableOpacity onPress={() => setActiveTab('calendar')}>
                <Text style={styles.seeAll}>Ver todos</Text>
              </TouchableOpacity>
            </View>
            {/* Aqui também limitamos a lista para mostrar apenas os próximos eventos. */}
            {upcomingEvents.map((event, index) => (
              <View key={index} style={styles.eventPreview}>
                <View style={[
                  styles.eventTypeIndicator,
                  { backgroundColor: 
                    event.type === 'exam' ? '#f44336' : 
                    event.type === 'holiday' ? '#4CAF50' : '#6B7280' 
                  }
                ]} />
                <View style={styles.eventPreviewContent}>
                  <Text style={styles.eventPreviewTitle} numberOfLines={1}>{event.title}</Text>
                  <Text style={styles.eventPreviewDate}>{formatDate(event.date, 'dd/MM/yyyy')}</Text>
                </View>
                {event.notification && <MaterialCommunityIcons name="bell-ring-outline" size={16} color="#374151" style={styles.notificationIcon} />}
              </View>
            ))}
          </View>
        )}

        {subjectAverages.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Desempenho por Matéria</Text>
              <TouchableOpacity onPress={() => setActiveTab('grades')}>
                <Text style={styles.seeAll}>Ver notas</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {/* Mostramos só algumas matérias para a home continuar leve e rápida. */}
              {subjectAverages.slice(0, 5).map((subject, index) => (
                <View key={index} style={styles.subjectCard}>
                  <Text style={styles.subjectCardName} numberOfLines={1}>{subject.subject}</Text>
                  <Text style={[styles.subjectCardAverage, { color: subject.color }]}>
                    {subject.average.toFixed(1)}
                  </Text>
                  <Text style={styles.subjectCardStatus}>{subject.status}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
    );
  };

  // Aqui ficam os eventos por ordem de data.
  const renderCalendar = () => {
    // Criamos uma cópia da lista para ordenar sem mexer no estado original.
    const sortedEvents = [...events].sort((a, b) => new Date(a.date) - new Date(b.date));
    
    return (
      <View style={styles.container}>
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Calendário</Text>
          <TouchableOpacity 
            style={styles.addButton}
            onPress={() => {
              // Aqui abrimos o modal já com valores prontos para um novo evento.
              setModalType('event');
              setFormData({
                title: '',
                date: formatDate(new Date()),
                type: 'event',
                notification: true,
                description: ''
              });
              setShowModal(true);
            }}
          >
            <Text style={styles.addButtonText}>+ Evento</Text>
          </TouchableOpacity>
        </View>

        {sortedEvents.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="calendar-month-outline" size={56} color="#9CA3AF" style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>Nenhum evento</Text>
            <Text style={styles.emptyText}>Adicione provas, trabalhos e feriados</Text>
          </View>
        ) : (
          <FlatList
            data={sortedEvents}
            keyExtractor={(item, index) => index.toString()}
            renderItem={({ item, index }) => {
              // Isto serve para marcar visualmente eventos já passados.
              const isPast = new Date(item.date) < new Date().setHours(0,0,0,0);
              return (
                <View style={[styles.listItem, isPast && styles.pastItem]}>
                  <View style={[
                    styles.eventTypeBadge,
                    { backgroundColor: 
                      item.type === 'exam' ? '#ffebee' : 
                      item.type === 'holiday' ? '#e8f5e9' : '#F3F4F6' 
                    }
                  ]}>
                    <MaterialCommunityIcons
                      name={item.type === 'exam' ? 'file-document-edit-outline' : item.type === 'holiday' ? 'party-popper' : 'pin-outline'}
                      size={22}
                      color="#374151"
                    />
                  </View>
                  <View style={styles.listItemContent}>
                    <Text style={[styles.listItemTitle, isPast && styles.pastText]}>{item.title}</Text>
                    <Text style={styles.listItemSubtitle}>
                      {formatDate(item.date, 'dd/MM/yyyy')} {isPast && '(Passado)'}
                    </Text>
                    {item.description ? (
                      <Text style={styles.listItemDescription} numberOfLines={2}>{item.description}</Text>
                    ) : null}
                    {item.notification && (
                      <Text style={styles.notificationBadge}>Lembrete ativo</Text>
                    )}
                  </View>
                  <TouchableOpacity 
                    style={styles.deleteButton}
                    onPress={() => {
                      Alert.alert(
                        'Confirmar',
                        'Deseja excluir este evento?',
                        [
                          { text: 'Cancelar', style: 'cancel' },
                          { 
                            text: 'Excluir', 
                            style: 'destructive',
                            onPress: () => {
                              // Se o evento tinha lembrete, apagamos o lembrete também.
                              if (item.notificationId) {
                                cancelNotification(item.notificationId);
                              }
                              const newEvents = events.filter((_, i) => i !== index);
                              setEvents(newEvents);
                            }
                          }
                        ]
                      );
                    }}
                  >
                    <MaterialCommunityIcons name="trash-can-outline" size={20} color="#6B7280" style={styles.deleteButtonText} />
                  </TouchableOpacity>
                </View>
              );
            }}
          />
        )}
      </View>
    );
  };

  // Esta tela organiza as tarefas e mostra o que já foi concluído.
  const renderTasks = () => (
    <View style={styles.container}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Tarefas</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => {
            // Preparamos o formulário para uma nova tarefa.
            setModalType('task');
            setFormData({
              title: '',
              date: formatDate(new Date()),
              priority: 'medium',
              notification: true,
              subject: ''
            });
            setShowModal(true);
          }}
        >
          <Text style={styles.addButtonText}>+ Tarefa</Text>
        </TouchableOpacity>
      </View>

      {tasks.length === 0 ? (
        <View style={styles.emptyState}>
          <MaterialCommunityIcons name="check-circle-outline" size={56} color="#9CA3AF" style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>Nenhuma tarefa</Text>
          <Text style={styles.emptyText}>Organize seus estudos e não esqueça nada!</Text>
        </View>
      ) : (
        <FlatList
          data={tasks}
          keyExtractor={(item, index) => index.toString()}
          renderItem={({ item, index }) => {
            // Uma tarefa atrasada é uma tarefa ainda não concluída e com data passada.
            const isOverdue = !item.completed && new Date(item.date) < new Date().setHours(0,0,0,0);
            return (
              <TouchableOpacity 
                style={[styles.listItem, item.completed && styles.completedItem]}
                onPress={() => {
                  // Ao tocar na tarefa, mudamos o estado dela.
                  const newTasks = [...tasks];
                  newTasks[index].completed = !newTasks[index].completed;
                  setTasks(newTasks);
                }}
              >
                <View style={styles.listItemLeft}>
                  <View style={[
                    styles.checkbox,
                    item.completed && styles.checkboxChecked,
                    isOverdue && !item.completed && styles.checkboxOverdue
                  ]}>
                    <Text style={styles.checkboxText}>
                      {item.completed ? '✓' : ''}
                    </Text>
                  </View>
                  <View style={styles.listItemContent}>
                    <Text style={[
                      styles.listItemTitle,
                      item.completed && styles.completedText,
                      isOverdue && !item.completed && styles.overdueText
                    ]}>
                      {item.title}
                    </Text>
                    <Text style={styles.listItemSubtitle}>
                      {formatDate(item.date, 'dd/MM/yyyy')} 
                      {item.subject && ` • ${item.subject}`}
                      {isOverdue && !item.completed && ' (Atrasada)'}
                    </Text>
                    {item.priority === 'high' && (
                      <Text style={styles.priorityBadge}>Alta Prioridade</Text>
                    )}
                    {item.notification && !item.completed && (
                      <Text style={styles.notificationBadge}>Lembrete</Text>
                    )}
                  </View>
                </View>
                <TouchableOpacity 
                  style={styles.deleteButton}
                  onPress={() => {
                    Alert.alert(
                      'Confirmar',
                      'Deseja excluir esta tarefa?',
                      [
                        { text: 'Cancelar', style: 'cancel' },
                        { 
                          text: 'Excluir', 
                          style: 'destructive',
                          onPress: () => {
                            // Também limpamos a notificação da tarefa, se existir.
                            if (item.notificationId) {
                              cancelNotification(item.notificationId);
                            }
                            const newTasks = tasks.filter((_, i) => i !== index);
                            setTasks(newTasks);
                          }
                        }
                      ]
                    );
                  }}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={20} color="#6B7280" style={styles.deleteButtonText} />
                </TouchableOpacity>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );

  // Nesta parte a pessoa vê as aulas separadas por dia.
  const renderSchedule = () => {
    const days = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    
    // Aqui ficam apenas as aulas do dia escolhido.
    const dayClasses = schedule
      .filter(c => c.day === selectedDay)
      .sort((a, b) => a.time.localeCompare(b.time));

    return (
      <View style={styles.container}>
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Horário</Text>
          <TouchableOpacity 
          style={styles.addButton}
          onPress={() => {
            // O modal já abre com o dia que está selecionado na tela.
            setModalType('class');
            setFormData({
                subject: '',
                teacher: '',
                day: selectedDay,
                time: '',
                room: ''
              });
              setShowModal(true);
            }}
          >
            <Text style={styles.addButtonText}>+ Aula</Text>
          </TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.daySelector}>
          {days.map(day => (
            <TouchableOpacity
              key={day}
              style={[
                styles.dayTab,
                selectedDay === day && styles.dayTabActive
              ]}
              onPress={() => setSelectedDay(day)}
            >
              <Text style={[
                styles.dayTabText,
                selectedDay === day && styles.dayTabTextActive
              ]}>{day}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {dayClasses.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="clock-outline" size={56} color="#9CA3AF" style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>Sem aulas em {selectedDay}</Text>
            <Text style={styles.emptyText}>Adicione suas aulas para este dia</Text>
          </View>
        ) : (
          <FlatList
            data={dayClasses}
            keyExtractor={(item, index) => index.toString()}
            renderItem={({ item, index }) => (
              <View style={styles.classCard}>
                <View style={styles.classTimeContainer}>
                  <Text style={styles.classTime}>{item.time}</Text>
                </View>
                <View style={styles.classContent}>
                  <Text style={styles.classSubject}>{item.subject}</Text>
                  {item.teacher && <Text style={styles.classTeacher}>{item.teacher}</Text>}
                  {item.room && <Text style={styles.classRoom}>Sala: {item.room}</Text>}
                </View>
                <TouchableOpacity 
                  style={styles.deleteButton}
                  onPress={() => {
                    const newSchedule = schedule.filter((_, i) => i !== schedule.indexOf(item));
                    setSchedule(newSchedule);
                  }}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={20} color="#6B7280" style={styles.deleteButtonText} />
                </TouchableOpacity>
              </View>
            )}
          />
        )}
      </View>
    );
  };

  // Aqui ficam as anotações rápidas de estudo.
  const renderNotes = () => (
    <View style={styles.container}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Anotações</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => {
            setModalType('note');
            setFormData({
              title: '',
              content: '',
              subject: '',
              date: formatDate(new Date())
            });
            setShowModal(true);
          }}
        >
          <Text style={styles.addButtonText}>+ Nota</Text>
        </TouchableOpacity>
      </View>

      {notes.length === 0 ? (
        <View style={styles.emptyState}>
          <MaterialCommunityIcons name="notebook-outline" size={56} color="#9CA3AF" style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>Nenhuma anotação</Text>
          <Text style={styles.emptyText}>Crie anotações para suas matérias</Text>
        </View>
      ) : (
          <FlatList
            // As anotações mais recentes aparecem primeiro.
            data={notes.sort((a, b) => new Date(b.date) - new Date(a.date))}
          keyExtractor={(item, index) => index.toString()}
          numColumns={2}
          renderItem={({ item, index }) => (
            <TouchableOpacity 
              style={styles.noteGridCard}
              onPress={() => {
                setModalType('note');
                setFormData({ ...item, isEditing: true, index });
                setShowModal(true);
              }}
            >
              <View style={styles.noteCardHeader}>
                {item.subject && (
                  <View style={styles.noteSubjectTag}>
                    <Text style={styles.noteSubjectText}>{item.subject}</Text>
                  </View>
                )}
                <Text style={styles.noteDate}>{formatDate(item.date, 'dd/MM')}</Text>
              </View>
              <Text style={styles.noteGridTitle} numberOfLines={2}>
                {item.title || 'Sem título'}
              </Text>
              <Text style={styles.noteGridContent} numberOfLines={4}>
                {item.content}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );

  // Esta tela mostra as notas guardadas e o resumo por matéria.
  const renderGrades = () => {
    // Reaproveitamos a mesma função para calcular o resumo do topo.
    const subjectAverages = calculateSubjectAverages();
    
    return (
      <View style={styles.container}>
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Notas</Text>
          <View style={styles.headerButtons}>
            <TouchableOpacity 
              style={[styles.addButton, { backgroundColor: '#4B5563', marginRight: 8 }]}
              onPress={() => setCalculatorVisible(true)}
            >
              <Text style={styles.addButtonText}>Calc</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.addButton}
              onPress={() => {
                setModalType('grade');
                setFormData({
                  subject: '',
                  grade: '',
                  date: formatDate(new Date()),
                  weight: '1',
                  description: ''
                });
                setShowModal(true);
              }}
            >
              <Text style={styles.addButtonText}>+ Nota</Text>
            </TouchableOpacity>
          </View>
        </View>

        {subjectAverages.length > 0 && (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>Resumo por Matéria</Text>
            {subjectAverages.map((subject, index) => (
              <View key={index} style={styles.summaryRow}>
                <Text style={styles.summarySubject} numberOfLines={1}>{subject.subject}</Text>
                <View style={styles.summaryInfo}>
                  <Text style={[styles.summaryAverage, { color: subject.color }]}>
                    {subject.average.toFixed(2)}
                  </Text>
                  <View style={[styles.statusDot, { backgroundColor: subject.color }]} />
                </View>
              </View>
            ))}
          </View>
        )}

        {grades.length === 0 ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons name="chart-line" size={56} color="#9CA3AF" style={styles.emptyIcon} />
            <Text style={styles.emptyTitle}>Nenhuma nota registrada</Text>
            <Text style={styles.emptyText}>Adicione suas notas para acompanhar seu desempenho</Text>
            <TouchableOpacity 
              style={[styles.primaryButton, { marginTop: 20 }]}
              onPress={() => setCalculatorVisible(true)}
            >
              <Text style={styles.primaryButtonText}>Calcular Média</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            // As notas mais recentes aparecem no topo da lista.
            data={grades.sort((a, b) => new Date(b.date) - new Date(a.date))}
            keyExtractor={(item, index) => index.toString()}
            renderItem={({ item, index }) => (
              <View style={styles.gradeCard}>
                <View style={styles.gradeInfo}>
                  <Text style={styles.gradeSubject}>{item.subject}</Text>
                  <Text style={styles.gradeDate}>{formatDate(item.date, 'dd/MM/yyyy')}</Text>
                  {item.description && (
                    <Text style={styles.gradeDescription} numberOfLines={1}>{item.description}</Text>
                  )}
                </View>
                <View style={styles.gradeValueContainer}>
                  <Text style={[
                    styles.gradeValue,
                    { color: parseFloat(item.grade) >= 6 ? '#4CAF50' : '#f44336' }
                  ]}>
                    {parseFloat(item.grade).toFixed(1)}
                  </Text>
                  {item.weight && item.weight !== '1' && (
                    <Text style={styles.gradeWeight}>Peso: {item.weight}</Text>
                  )}
                </View>
                <TouchableOpacity 
                  style={styles.deleteButton}
                  onPress={() => {
                    const newGrades = grades.filter((_, i) => i !== index);
                    setGrades(newGrades);
                  }}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={20} color="#6B7280" style={styles.deleteButtonText} />
                </TouchableOpacity>
              </View>
            )}
          />
        )}
      </View>
    );
  };

  // Aqui guardamos metas para acompanhar o progresso.
  const renderGoals = () => (
    <View style={styles.container}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Metas</Text>
        <TouchableOpacity 
          style={styles.addButton}
          onPress={() => {
            setModalType('goal');
            setFormData({
              title: '',
              deadline: formatDate(new Date()),
              progress: 0,
              category: 'study'
            });
            setShowModal(true);
          }}
        >
          <Text style={styles.addButtonText}>+ Meta</Text>
        </TouchableOpacity>
      </View>

      {goals.length === 0 ? (
        <View style={styles.emptyState}>
          <MaterialCommunityIcons name="target" size={56} color="#9CA3AF" style={styles.emptyIcon} />
          <Text style={styles.emptyTitle}>Nenhuma meta definida</Text>
          <Text style={styles.emptyText}>Defina metas para acompanhar seu progresso acadêmico</Text>
        </View>
      ) : (
        <FlatList
          data={goals}
          keyExtractor={(item, index) => index.toString()}
          renderItem={({ item, index }) => (
            <View style={styles.goalCard}>
              <View style={styles.goalHeader}>
                <Text style={styles.goalTitle}>{item.title}</Text>
                <TouchableOpacity 
                  onPress={() => {
                    const newGoals = goals.filter((_, i) => i !== index);
                    setGoals(newGoals);
                  }}
                >
                  <Text style={styles.deleteGoalText}>Excluir</Text>
                </TouchableOpacity>
              </View>
              
              <Text style={styles.goalDeadline}>
                Prazo: {formatDate(item.deadline, 'dd/MM/yyyy')}
              </Text>
              
              <View style={styles.progressSection}>
                <View style={styles.progressBarBg}>
                  <View 
                    style={[
                      styles.progressBarFill, 
                      { width: `${Math.min(item.progress || 0, 100)}%` },
                      item.progress >= 100 && styles.progressBarComplete
                    ]} 
                  />
                </View>
                <Text style={styles.progressText}>{item.progress || 0}%</Text>
              </View>

              <View style={styles.goalActions}>
                <TouchableOpacity 
                  style={styles.progressBtn}
                  onPress={() => {
                    // Este botão reduz o progresso, mas nunca deixa ficar abaixo de 0.
                    const newGoals = [...goals];
                    if (newGoals[index].progress > 0) {
                      newGoals[index].progress = Math.max((newGoals[index].progress || 0) - 10, 0);
                      setGoals(newGoals);
                    }
                  }}
                >
                  <Text>-10%</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={[
                    styles.progressBtn, 
                    styles.progressBtnMain,
                    item.progress >= 100 && styles.progressBtnComplete
                  ]}
                  onPress={() => {
                    // Este botão aumenta o progresso, mas nunca passa dos 100%.
                    const newGoals = [...goals];
                    if (newGoals[index].progress < 100) {
                      newGoals[index].progress = Math.min((newGoals[index].progress || 0) + 10, 100);
                      setGoals(newGoals);
                    }
                  }}
                >
                  <Text style={item.progress >= 100 ? styles.progressBtnCompleteText : styles.progressBtnMainText}>
                    {item.progress >= 100 ? 'Concluído' : '+10%'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );

  // Esta janela calcula a média sem sair da app.
  const renderCalculator = () => (
    <Modal visible={calculatorVisible} animationType="slide" transparent={true}>
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.calculatorOverlay}
      >
        <View style={styles.calculatorContent}>
          <View style={styles.calculatorHeader}>
            <Text style={styles.calculatorTitle}>Calculadora de Média</Text>
            <TouchableOpacity onPress={() => setCalculatorVisible(false)}>
              <Text style={styles.closeCalculator}>✕</Text>
            </TouchableOpacity>
          </View>
          
          <ScrollView showsVerticalScrollIndicator={false}>
            <TextInput
              style={styles.calculatorInput}
              placeholder="Nome da Matéria (opcional)"
              value={calculatorData.subject}
              onChangeText={(text) => setCalculatorData({...calculatorData, subject: text})}
              placeholderTextColor="#999"
            />

            <Text style={styles.calculatorLabel}>Notas e Pesos:</Text>
            
            {/* Criamos 4 linhas iguais para a pessoa preencher notas e pesos. */}
            {[0, 1, 2, 3].map((index) => (
              <View key={index} style={styles.gradeRow}>
                <View style={styles.gradeInputContainer}>
                  <Text style={styles.inputHelper}>Nota {index + 1}</Text>
                  <TextInput
                    style={styles.smallInput}
                    placeholder="0-10"
                    value={calculatorData.grades[index]}
                    onChangeText={(text) => {
                      // Guardamos cada nota na posição certa do array.
                      const newGrades = [...calculatorData.grades];
                      newGrades[index] = text;
                      setCalculatorData({...calculatorData, grades: newGrades});
                    }}
                    keyboardType="numeric"
                    maxLength={4}
                    placeholderTextColor="#999"
                  />
                </View>
                
                <View style={styles.weightInputContainer}>
                  <Text style={styles.inputHelper}>Peso</Text>
                  <TextInput
                    style={styles.smallInput}
                    placeholder="1"
                    value={calculatorData.weights[index]}
                    onChangeText={(text) => {
                      // Guardamos também o peso correspondente a essa nota.
                      const newWeights = [...calculatorData.weights];
                      newWeights[index] = text;
                      setCalculatorData({...calculatorData, weights: newWeights});
                    }}
                    keyboardType="numeric"
                    placeholderTextColor="#999"
                  />
                </View>
              </View>
            ))}

            <TouchableOpacity 
              style={styles.calculateBtn}
              onPress={calculateAverage}
            >
              <Text style={styles.calculateBtnText}>Calcular Média</Text>
            </TouchableOpacity>

            {calculatorData.average > 0 && (
              <View style={styles.resultCard}>
                <Text style={styles.resultLabel}>Sua Média</Text>
                <Text style={[
                  styles.resultValue,
                  { color: calculatorData.average >= 6 ? '#4CAF50' : '#f44336' }
                ]}>
                  {calculatorData.average.toFixed(2)}
                </Text>
                <Text style={styles.resultStatus}>{calculatorData.status}</Text>
                
                {calculatorData.subject && (
                  <TouchableOpacity 
                    style={styles.saveGradeBtn}
                    onPress={() => {
                      // Se existir nome da matéria, a média calculada pode ser guardada nas notas.
                      setGrades([...grades, {
                        subject: calculatorData.subject,
                        grade: calculatorData.average.toString(),
                        date: formatDate(new Date()),
                        weight: '1',
                        description: 'Média calculada'
                      }]);
                      Alert.alert('Sucesso', 'Média salva nas suas notas!');
                      setCalculatorVisible(false);
                      setCalculatorData({
                        subject: '',
                        grades: ['', '', '', ''],
                        weights: ['1', '1', '1', '1'],
                        average: 0,
                        status: ''
                      });
                    }}
                  >
                    <Text style={styles.saveGradeBtnText}>Salvar nas Notas</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </ScrollView>

          <View style={styles.calculatorFooter}>
            <TouchableOpacity 
              style={styles.clearBtn}
              onPress={() => {
                // Este botão volta a calculadora ao estado inicial.
                setCalculatorData({
                  subject: '',
                  grades: ['', '', '', ''],
                  weights: ['1', '1', '1', '1'],
                  average: 0,
                  status: ''
                });
              }}
            >
              <Text style={styles.clearBtnText}>Limpar</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.closeBtn}
              onPress={() => setCalculatorVisible(false)}
            >
              <Text style={styles.closeBtnText}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  // Este modal serve para criar ou editar os itens da agenda.
  const renderModal = () => {
    // O título muda conforme o tipo de item escolhido.
    const getModalTitle = () => {
      switch(modalType) {
        case 'event': return formData.isEditing ? 'Editar Evento' : 'Novo Evento';
        case 'task': return formData.isEditing ? 'Editar Tarefa' : 'Nova Tarefa';
        case 'class': return 'Nova Aula';
        case 'note': return formData.isEditing ? 'Editar Anotação' : 'Nova Anotação';
        case 'grade': return 'Nova Nota';
        case 'goal': return 'Nova Meta';
        default: return 'Adicionar';
      }
    };

    const handleSave = async () => {
      // Primeiro confirmamos se o formulário tem o mínimo necessário.
      if ((modalType === 'event' || modalType === 'task' || modalType === 'goal') && !formData.title?.trim()) {
        Alert.alert('Atencao', 'Digite um titulo');
        return;
      }
      if (modalType === 'class') {
        if (!formData.subject?.trim()) {
          Alert.alert('Atencao', 'Digite a materia');
          return;
        }
        if (!formData.day?.trim()) {
          Alert.alert('Atencao', 'Selecione o dia da semana');
          return;
        }
        if (!formData.time?.trim()) {
          Alert.alert('Atencao', 'Digite o horario');
          return;
        }
      }
      if (modalType === 'note' && !formData.content?.trim()) {
        Alert.alert('Atencao', 'Digite o conteudo da anotacao');
        return;
      }
      if (modalType === 'grade') {
        if (!formData.subject?.trim()) {
          Alert.alert('Atencao', 'Digite a materia');
          return;
        }
        const grade = parseFloat(formData.grade);
        if (isNaN(grade) || grade < 0 || grade > 10) {
          Alert.alert('Atencao', 'Digite uma nota valida entre 0 e 10');
          return;
        }
      }

      // Fazemos uma cópia dos dados para poder ajustar antes de guardar.
      const newItem = { ...formData };
      let notificationId = null;

      // Se houver lembrete, criamos a notificação antes de guardar.
      if ((modalType === 'event' || modalType === 'task') && formData.notification && formData.date) {
        notificationId = Date.now().toString();
        await scheduleNotification(
          modalType === 'event' ? 'Lembrete: Evento' : 'Lembrete: Tarefa',
          formData.title,
          formData.date,
          notificationId
        );
        newItem.notificationId = notificationId;
      }

      // Depois enviamos o item para a lista certa.
      switch(modalType) {
        case 'event':
          if (formData.isEditing) {
            // Se for edição, trocamos apenas o item escolhido.
            const newEvents = [...events];
            newEvents[formData.index] = newItem;
            setEvents(newEvents);
          } else {
            // Se for novo, juntamos o item ao fim da lista.
            setEvents([...events, newItem]);
          }
          break;
        case 'task':
          // Toda tarefa nova começa por fazer.
          newItem.completed = false;
          setTasks([...tasks, newItem]);
          break;
        case 'class':
          setSchedule([...schedule, newItem]);
          break;
        case 'note':
          if (formData.isEditing) {
            // Nas anotações também substituímos apenas o item que foi aberto.
            const newNotes = [...notes];
            newNotes[formData.index] = newItem;
            setNotes(newNotes);
          } else {
            setNotes([...notes, newItem]);
          }
          break;
        case 'grade':
          setGrades([...grades, newItem]);
          break;
        case 'goal':
          // Garantimos que o progresso fica guardado como número.
          newItem.progress = parseInt(newItem.progress) || 0;
          setGoals([...goals, newItem]);
          break;
      }

      // Depois de guardar, fechamos o modal e limpamos os campos.
      setShowModal(false);
      setFormData({});
      
      if (!formData.isEditing) {
        Alert.alert('Sucesso', 'Item adicionado com sucesso!');
      }
    };

    // Cada tipo de item mostra apenas os campos que precisa.
    const renderFields = () => {
      switch(modalType) {
        case 'event':
          return (
            <>
              <Text style={styles.modalLabel}>Título *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: Prova de Matemática"
                value={formData.title || ''}
                onChangeText={(text) => setFormData({...formData, title: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Data *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="AAAA-MM-DD"
                value={formData.date || ''}
                onChangeText={(text) => setFormData({...formData, date: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Tipo</Text>
              <View style={styles.typeSelector}>
                {[
                  { id: 'event', label: 'Evento', color: '#6B7280' },
                  { id: 'exam', label: 'Prova', color: '#f44336' },
                  { id: 'holiday', label: 'Feriado', color: '#4CAF50' }
                ].map(type => (
                  <TouchableOpacity
                    key={type.id}
                    style={[
                      styles.typeOption, 
                      formData.type === type.id && { backgroundColor: type.color }
                    ]}
                    onPress={() => setFormData({...formData, type: type.id})}
                  >
                    <Text style={[
                      styles.typeOptionText,
                      formData.type === type.id && styles.typeOptionTextActive
                    ]}>{type.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              
              <Text style={styles.modalLabel}>Descrição (opcional)</Text>
              <TextInput
                style={styles.modalTextArea}
                placeholder="Adicione detalhes..."
                value={formData.description || ''}
                onChangeText={(text) => setFormData({...formData, description: text})}
                multiline
                numberOfLines={3}
                placeholderTextColor="#999"
              />
              
              <View style={styles.notificationToggle}>
                <Text style={styles.modalLabel}>Receber lembrete?</Text>
                <TouchableOpacity
                  style={[styles.toggleBtn, formData.notification && styles.toggleBtnActive]}
                  onPress={() => setFormData({...formData, notification: !formData.notification})}
                >
                  <Text style={styles.toggleBtnText}>
                    {formData.notification ? 'SIM' : 'NÃO'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          );

        case 'task':
          return (
            <>
              <Text style={styles.modalLabel}>Tarefa *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="O que precisa fazer?"
                value={formData.title || ''}
                onChangeText={(text) => setFormData({...formData, title: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Matéria (opcional)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: Matemática"
                value={formData.subject || ''}
                onChangeText={(text) => setFormData({...formData, subject: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Data de Entrega *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="AAAA-MM-DD"
                value={formData.date || ''}
                onChangeText={(text) => setFormData({...formData, date: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Prioridade</Text>
              <View style={styles.typeSelector}>
                {[
                  { id: 'low', label: 'Baixa', color: '#4CAF50' },
                  { id: 'medium', label: 'Média', color: '#FF9800' },
                  { id: 'high', label: 'Alta', color: '#f44336' }
                ].map(priority => (
                  <TouchableOpacity
                    key={priority.id}
                    style={[
                      styles.typeOption, 
                      formData.priority === priority.id && { backgroundColor: priority.color }
                    ]}
                    onPress={() => setFormData({...formData, priority: priority.id})}
                  >
                    <Text style={[
                      styles.typeOptionText,
                      formData.priority === priority.id && styles.typeOptionTextActive
                    ]}>{priority.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              
              <View style={styles.notificationToggle}>
                <Text style={styles.modalLabel}>Receber lembrete?</Text>
                <TouchableOpacity
                  style={[styles.toggleBtn, formData.notification && styles.toggleBtnActive]}
                  onPress={() => setFormData({...formData, notification: !formData.notification})}
                >
                  <Text style={styles.toggleBtnText}>
                    {formData.notification ? 'SIM' : 'NÃO'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          );

        case 'class':
          return (
            <>
              <Text style={styles.modalLabel}>Matéria *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: Matemática"
                value={formData.subject || ''}
                onChangeText={(text) => setFormData({...formData, subject: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Professor(a)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Nome do professor"
                value={formData.teacher || ''}
                onChangeText={(text) => setFormData({...formData, teacher: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Dia da Semana *</Text>
              <View style={styles.daySelectorModal}>
                {['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map(day => (
                  <TouchableOpacity
                    key={day}
                    style={[
                      styles.dayOptionModal,
                      formData.day === day && styles.dayOptionModalActive
                    ]}
                    onPress={() => setFormData({...formData, day})}
                  >
                    <Text style={[
                      styles.dayOptionModalText,
                      formData.day === day && styles.dayOptionModalTextActive
                    ]}>{day.charAt(0)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              
              <Text style={styles.modalLabel}>Horário * (Ex: 08:00-09:30)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="08:00-09:30"
                value={formData.time || ''}
                onChangeText={(text) => setFormData({...formData, time: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Sala (opcional)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Número da sala"
                value={formData.room || ''}
                onChangeText={(text) => setFormData({...formData, room: text})}
                placeholderTextColor="#999"
              />
            </>
          );

        case 'note':
          return (
            <>
              <Text style={styles.modalLabel}>Título</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Título da anotação"
                value={formData.title || ''}
                onChangeText={(text) => setFormData({...formData, title: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Matéria</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Matéria relacionada"
                value={formData.subject || ''}
                onChangeText={(text) => setFormData({...formData, subject: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Conteúdo *</Text>
              <TextInput
                style={styles.modalTextArea}
                placeholder="Escreva sua anotação aqui..."
                value={formData.content || ''}
                onChangeText={(text) => setFormData({...formData, content: text})}
                multiline
                numberOfLines={6}
                placeholderTextColor="#999"
                textAlignVertical="top"
              />
            </>
          );

        case 'grade':
          return (
            <>
              <Text style={styles.modalLabel}>Matéria *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Nome da matéria"
                value={formData.subject || ''}
                onChangeText={(text) => setFormData({...formData, subject: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Nota * (0-10)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: 7.5"
                value={formData.grade || ''}
                onChangeText={(text) => setFormData({...formData, grade: text})}
                keyboardType="numeric"
                placeholderTextColor="#999"
              />
              
              <View style={styles.row}>
                <View style={[styles.inputGroup, { flex: 1, marginRight: 10 }]}>
                  <Text style={styles.modalLabel}>Peso</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="1"
                    value={formData.weight || ''}
                    onChangeText={(text) => setFormData({...formData, weight: text})}
                    keyboardType="numeric"
                    placeholderTextColor="#999"
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.modalLabel}>Data</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="AAAA-MM-DD"
                    value={formData.date || ''}
                    onChangeText={(text) => setFormData({...formData, date: text})}
                    placeholderTextColor="#999"
                  />
                </View>
              </View>
              
              <Text style={styles.modalLabel}>Descrição (Ex: Prova 1, Trabalho)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Tipo de avaliação"
                value={formData.description || ''}
                onChangeText={(text) => setFormData({...formData, description: text})}
                placeholderTextColor="#999"
              />
            </>
          );

        case 'goal':
          return (
            <>
              <Text style={styles.modalLabel}>Meta *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Ex: Ler 5 livros este semestre"
                value={formData.title || ''}
                onChangeText={(text) => setFormData({...formData, title: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Prazo *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="AAAA-MM-DD"
                value={formData.deadline || ''}
                onChangeText={(text) => setFormData({...formData, deadline: text})}
                placeholderTextColor="#999"
              />
              
              <Text style={styles.modalLabel}>Progresso Inicial (%)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="0"
                value={formData.progress?.toString() || '0'}
                onChangeText={(text) => setFormData({...formData, progress: parseInt(text) || 0})}
                keyboardType="numeric"
                placeholderTextColor="#999"
              />
            </>
          );

        default:
          return null;
      }
    };

    return (
      <Modal visible={showModal} animationType="slide" transparent={true}>
        <KeyboardAvoidingView 
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{getModalTitle()}</Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Text style={styles.closeModalText}>✕</Text>
              </TouchableOpacity>
            </View>
            
            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {renderFields()}
              <View style={{ height: 100 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity 
                style={styles.cancelModalBtn}
                onPress={() => setShowModal(false)}
              >
                <Text style={styles.cancelModalBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.saveModalBtn}
                onPress={handleSave}
              >
                <Text style={styles.saveModalBtnText}>Salvar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  };

  // Esta função decide qual tela aparece no centro da app.
  const renderContent = () => {
    if (showSplash) return renderSplash();
    if (!profileSaved) return renderProfile();

    switch(activeTab) {
      case 'home': return renderHome();
      case 'calendar': return renderCalendar();
      case 'tasks': return renderTasks();
      case 'schedule': return renderSchedule();
      case 'notes': return renderNotes();
      case 'grades': return renderGrades();
      case 'goals': return renderGoals();
      default: return renderHome();
    }
  };

  // Esta barra em baixo deixa a pessoa trocar de área.
  const renderTabBar = () => {
    if (!profileSaved || showSplash) return null;

    const tabs = [
      { id: 'home', icon: 'home-variant-outline', label: 'Início' },
      { id: 'calendar', icon: 'calendar-month-outline', label: 'Eventos' },
      { id: 'tasks', icon: 'check-circle-outline', label: 'Tarefas' },
      { id: 'schedule', icon: 'clock-outline', label: 'Horário' },
      { id: 'notes', icon: 'notebook-outline', label: 'Anotações' },
      { id: 'grades', icon: 'chart-line', label: 'Notas' },
      { id: 'goals', icon: 'target', label: 'Metas' },
    ];

    return (
      <View style={styles.tabBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarContent}
        >
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab.id}
              style={[
                styles.tabItem,
                activeTab === tab.id && styles.tabItemActive
              ]}
              onPress={() => setActiveTab(tab.id)}
            >
              <MaterialCommunityIcons
                name={tab.icon}
                size={24}
                color={activeTab === tab.id ? '#111827' : '#6B7280'}
                style={[
                  styles.tabIcon,
                  activeTab === tab.id && styles.tabIconActive
                ]}
              />
              <Text style={[
                styles.tabLabel,
                activeTab === tab.id && styles.tabLabelActive
              ]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar backgroundColor="#F3F4F6" barStyle="dark-content" />
      <View style={styles.appContainer}>
        {/* O conteúdo principal muda conforme a aba aberta. */}
        {renderContent()}
        {/* A barra só aparece depois do perfil estar pronto. */}
        {renderTabBar()}
        {/* Estes modais aparecem por cima da tela quando são chamados. */}
        {showModal && renderModal()}
        {calculatorVisible && renderCalculator()}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  appContainer: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  
  // Tela inicial
  splashContainer: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  splashTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1F2937',
    marginTop: 20,
    letterSpacing: 0.5,
  },
  splashSubtitle: {
    fontSize: 16,
    color: '#6B7280',
    marginTop: 10,
    textAlign: 'center',
  },
  splashLoader: {
    flexDirection: 'row',
    marginTop: 40,
  },
  splashDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#374151',
    marginHorizontal: 5,
    opacity: 0.4,
  },
  
  // Logótipo
  logoContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoFrame: {
    backgroundColor: '#F3F4F6',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoImage: {
    opacity: 0.98,
  },
  
  // Container principal
  container: {
    flex: 1,
    padding: 16,
    paddingBottom: 100,
  },
  
  // Perfil
  profileHeader: {
    alignItems: 'center',
    marginBottom: 26,
    marginTop: 20,
  },
  welcomeTitle: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#0F172A',
    marginTop: 18,
  },
  welcomeSubtitle: {
    fontSize: 15,
    color: '#475569',
    marginTop: 6,
  },
  
  // Cartões
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E3ECF8',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 5,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 15,
  },
  
  // Campos
  inputGroup: {
    marginBottom: 15,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D9E5F5',
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    backgroundColor: '#F8FBFF',
    color: '#333',
  },
  inputError: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  inputHintText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 6,
    lineHeight: 18,
  },
  inputErrorText: {
    fontSize: 12,
    color: '#DC2626',
    marginTop: 6,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
  },
  
  // Botões
  primaryButton: {
    backgroundColor: '#374151',
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#374151',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  
  // Lista de recursos
  featuresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  featureItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  featureIcon: {
    marginRight: 10,
  },
  featureText: {
    fontSize: 13,
    color: '#555',
  },
  
  // Cabeçalho da home
  homeHeader: {
    backgroundColor: '#F3F4F6',
    margin: -16,
    marginBottom: 20,
    padding: 22,
    paddingTop: 40,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  homeHeaderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  greeting: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  schoolInfo: {
    fontSize: 14,
    color: '#4B5563',
    marginTop: 4,
  },
  yearInfo: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  editProfileBtn: {
    backgroundColor: '#E5E7EB',
    padding: 8,
    borderRadius: 20,
  },
  editProfileText: {
    opacity: 0.9,
  },
  overallAverageCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 15,
    marginTop: 20,
    alignItems: 'center',
  },
  overallAverageLabel: {
    color: '#6B7280',
    fontSize: 12,
  },
  overallAverageValue: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
  },
  overallAverageStatus: {
    color: '#374151',
    fontSize: 12,
    marginTop: 4,
  },
  
  // Ações rápidas
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  quickAction: {
    alignItems: 'center',
    width: '24%',
    position: 'relative',
  },
  quickActionIconBg: {
    width: 62,
    height: 62,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  quickActionIcon: {
    marginBottom: 0,
  },
  quickActionLabel: {
    fontSize: 12,
    color: '#555',
    marginTop: 8,
    fontWeight: '500',
    textAlign: 'center',
  },
  quickActionBadge: {
    position: 'absolute',
    top: -4,
    right: 4,
    backgroundColor: '#f44336',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickActionBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: 'bold',
    paddingHorizontal: 5,
  },
  
  // Blocos da home
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  seeAll: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '600',
  },
  
  // Resumos rápidos
  taskPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  taskPreviewCheck: {
    fontSize: 20,
    color: '#374151',
    marginRight: 12,
  },
  taskPreviewContent: {
    flex: 1,
  },
  taskPreviewTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  taskPreviewDate: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  notificationIcon: {
    fontSize: 14,
  },
  eventPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  eventTypeIndicator: {
    width: 4,
    height: 40,
    borderRadius: 2,
    marginRight: 12,
  },
  eventPreviewContent: {
    flex: 1,
  },
  eventPreviewTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
  },
  eventPreviewDate: {
    fontSize: 12,
    color: '#888',
    marginTop: 2,
  },
  subjectCard: {
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    marginRight: 10,
    minWidth: 120,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  subjectCardName: {
    fontSize: 12,
    color: '#666',
    marginBottom: 5,
  },
  subjectCardAverage: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  subjectCardStatus: {
    fontSize: 10,
    color: '#888',
    marginTop: 2,
  },
  
  // Cabeçalho das páginas
  pageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 10,
  },
  pageTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  headerButtons: {
    flexDirection: 'row',
  },
  addButton: {
    backgroundColor: '#374151',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  
  // Estado vazio
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
    opacity: 0.3,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    maxWidth: 250,
  },
  
  // Itens das listas
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  pastItem: {
    opacity: 0.6,
  },
  pastText: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  listItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#374151',
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#374151',
  },
  checkboxOverdue: {
    borderColor: '#f44336',
  },
  checkboxText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  listItemContent: {
    flex: 1,
  },
  listItemTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  listItemSubtitle: {
    fontSize: 12,
    color: '#888',
    marginTop: 3,
  },
  listItemDescription: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  completedText: {
    textDecorationLine: 'line-through',
    color: '#999',
  },
  overdueText: {
    color: '#f44336',
  },
  completedItem: {
    backgroundColor: '#f5f5f5',
  },
  eventTypeBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  priorityBadge: {
    fontSize: 11,
    color: '#f44336',
    marginTop: 4,
  },
  notificationBadge: {
    fontSize: 11,
    color: '#FF9800',
    marginTop: 4,
  },
  deleteButton: {
    padding: 8,
  },
  deleteButtonText: {
    fontSize: 18,
  },
  
  // Seletor de dias
  daySelector: {
    flexDirection: 'row',
    marginBottom: 15,
  },
  dayTab: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 8,
    borderRadius: 20,
    backgroundColor: '#fff',
  },
  dayTabActive: {
    backgroundColor: '#374151',
  },
  dayTabText: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
  },
  dayTabTextActive: {
    color: '#fff',
  },
  
  // Cartão da aula
  classCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  classTimeContainer: {
    backgroundColor: '#f0f0f0',
    padding: 10,
    borderRadius: 8,
    marginRight: 15,
    minWidth: 70,
    alignItems: 'center',
  },
  classTime: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  classContent: {
    flex: 1,
  },
  classSubject: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  classTeacher: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  classRoom: {
    fontSize: 12,
    color: '#888',
    marginTop: 1,
  },
  
  // Grelha das anotações
  noteGridCard: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    margin: 5,
    minHeight: 150,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  noteCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  noteSubjectTag: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  noteSubjectText: {
    fontSize: 10,
    color: '#4B5563',
    fontWeight: '600',
  },
  noteDate: {
    fontSize: 10,
    color: '#999',
  },
  noteGridTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 6,
  },
  noteGridContent: {
    fontSize: 12,
    color: '#666',
    lineHeight: 18,
  },
  
  // Cartão de resumo
  summaryCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  summarySubject: {
    fontSize: 14,
    color: '#333',
    flex: 1,
  },
  summaryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryAverage: {
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  
  // Cartão da nota
  gradeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  gradeInfo: {
    flex: 1,
  },
  gradeSubject: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  gradeDate: {
    fontSize: 11,
    color: '#888',
    marginTop: 2,
  },
  gradeDescription: {
    fontSize: 11,
    color: '#666',
    marginTop: 2,
  },
  gradeValueContainer: {
    alignItems: 'center',
    marginRight: 10,
  },
  gradeValue: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  gradeWeight: {
    fontSize: 10,
    color: '#999',
    marginTop: 2,
  },
  
  // Cartão da meta
  goalCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  goalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  goalTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
    flex: 1,
  },
  deleteGoalText: {
    fontSize: 16,
    padding: 4,
  },
  goalDeadline: {
    fontSize: 12,
    color: '#666',
    marginBottom: 12,
  },
  progressSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  progressBarBg: {
    flex: 1,
    height: 8,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginRight: 10,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#4CAF50',
    borderRadius: 4,
  },
  progressBarComplete: {
    backgroundColor: '#374151',
  },
  progressText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#333',
    minWidth: 35,
  },
  goalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  progressBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#f0f0f0',
    marginLeft: 8,
  },
  progressBtnMain: {
    backgroundColor: '#374151',
  },
  progressBtnComplete: {
    backgroundColor: '#4CAF50',
  },
  progressBtnMainText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 12,
  },
  progressBtnCompleteText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 12,
  },
  
  // Barra inferior
  tabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderTopWidth: 0,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 25 : 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 8,
  },
  tabBarContent: {
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 84,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 2,
  },
  tabItemActive: {
    backgroundColor: '#E5E7EB',
    borderRadius: 14,
  },
  tabIcon: {
    marginBottom: 3,
  },
  tabIconActive: {
    transform: [{ scale: 1.1 }],
  },
  tabLabel: {
    fontSize: 11,
    color: '#666',
    textAlign: 'center',
  },
  tabLabelActive: {
    color: '#374151',
    fontWeight: '600',
  },
  
  // Janela modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  closeModalText: {
    fontSize: 20,
    color: '#666',
    padding: 5,
  },
  modalBody: {
    padding: 20,
    maxHeight: 400,
  },
  modalLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 8,
    marginTop: 15,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    backgroundColor: '#fafafa',
    color: '#333',
  },
  modalTextArea: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    backgroundColor: '#fafafa',
    color: '#333',
    minHeight: 100,
    textAlignVertical: 'top',
  },
  typeSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  typeOption: {
    flex: 1,
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  typeOptionText: {
    fontSize: 12,
    color: '#555',
  },
  typeOptionTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  daySelectorModal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayOptionModal: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayOptionModalActive: {
    backgroundColor: '#374151',
  },
  dayOptionModalText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
  },
  dayOptionModalTextActive: {
    color: '#fff',
  },
  notificationToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  toggleBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
  },
  toggleBtnActive: {
    backgroundColor: '#E8F5E9',
  },
  toggleBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  modalFooter: {
    flexDirection: 'row',
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  cancelModalBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#f5f5f5',
    marginRight: 10,
    alignItems: 'center',
  },
  cancelModalBtnText: {
    color: '#666',
    fontSize: 15,
    fontWeight: '600',
  },
  saveModalBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#374151',
    marginLeft: 10,
    alignItems: 'center',
  },
  saveModalBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  
  // Calculadora
  calculatorOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  calculatorContent: {
    backgroundColor: '#fff',
    borderRadius: 20,
    width: '100%',
    maxHeight: '80%',
    padding: 20,
  },
  calculatorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  calculatorTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
  },
  closeCalculator: {
    fontSize: 24,
    color: '#666',
    padding: 5,
  },
  calculatorInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    marginBottom: 15,
  },
  calculatorLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555',
    marginBottom: 10,
  },
  gradeRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  gradeInputContainer: {
    flex: 1,
    marginRight: 10,
  },
  weightInputContainer: {
    width: 80,
  },
  inputHelper: {
    fontSize: 11,
    color: '#888',
    marginBottom: 4,
  },
  smallInput: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    textAlign: 'center',
  },
  calculateBtn: {
    backgroundColor: '#374151',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  calculateBtnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resultCard: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    padding: 20,
    marginTop: 20,
    alignItems: 'center',
  },
  resultLabel: {
    fontSize: 14,
    color: '#666',
  },
  resultValue: {
    fontSize: 48,
    fontWeight: 'bold',
    marginVertical: 10,
  },
  resultStatus: {
    fontSize: 16,
    fontWeight: '600',
    color: '#555',
  },
  saveGradeBtn: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 15,
  },
  saveGradeBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  calculatorFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  clearBtn: {
    flex: 1,
    padding: 12,
    backgroundColor: '#ffebee',
    borderRadius: 10,
    alignItems: 'center',
    marginRight: 10,
  },
  clearBtnText: {
    color: '#f44336',
    fontWeight: '600',
  },
  closeBtn: {
    flex: 1,
    padding: 12,
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    alignItems: 'center',
    marginLeft: 10,
  },
  closeBtnText: {
    color: '#666',
    fontWeight: '600',
  },
});

export default App;


