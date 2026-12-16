package tech.ayzen.okass.di

import android.os.Handler
import android.os.Looper
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import tech.ayzen.okass.BuildConfig
import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.HttpApiTransport
import tech.ayzen.okass.core.workspace.HttpWorkspaceRepository
import tech.ayzen.okass.core.workspace.WorkspaceRepository
import tech.ayzen.okass.core.workspace.batches.BatchRepository
import tech.ayzen.okass.core.workspace.batches.HttpBatchRepository
import tech.ayzen.okass.core.workspace.guardians.GuardianDetailRepository
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectoryRepository
import tech.ayzen.okass.core.workspace.guardians.HttpGuardianDetailRepository
import tech.ayzen.okass.core.workspace.guardians.HttpGuardianDirectoryRepository
import tech.ayzen.okass.core.workspace.students.HttpStudentDetailRepository
import tech.ayzen.okass.core.workspace.students.HttpStudentRepository
import tech.ayzen.okass.core.workspace.students.StudentDetailRepository
import tech.ayzen.okass.core.workspace.students.StudentRepository
import tech.ayzen.okass.core.workspace.summary.HttpSummaryRepository
import tech.ayzen.okass.core.workspace.summary.SummaryRepository
import tech.ayzen.okass.workspace.WorkspaceExecutors
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object WorkspaceModule {
    @Provides
    @Singleton
    fun provideWorkspaceRepository(session: SessionManager): WorkspaceRepository =
        HttpWorkspaceRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideSummaryRepository(session: SessionManager): SummaryRepository =
        HttpSummaryRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideStudentRepository(session: SessionManager): StudentRepository =
        HttpStudentRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideBatchRepository(session: SessionManager): BatchRepository =
        HttpBatchRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideGuardianDirectoryRepository(session: SessionManager): GuardianDirectoryRepository =
        HttpGuardianDirectoryRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideGuardianDetailRepository(session: SessionManager): GuardianDetailRepository =
        HttpGuardianDetailRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideStudentDetailRepository(session: SessionManager): StudentDetailRepository =
        HttpStudentDetailRepository(session, HttpApiTransport(BuildConfig.API_BASE_URL))

    @Provides
    @Singleton
    fun provideWorkspaceExecutors(): WorkspaceExecutors {
        val mainHandler = Handler(Looper.getMainLooper())
        return WorkspaceExecutors(
            io = Executors.newCachedThreadPool { runnable -> Thread(runnable, "okass-workspace").apply { isDaemon = true } },
            main = Executor { mainHandler.post(it) },
        )
    }
}
